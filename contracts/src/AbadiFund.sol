// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {Pqc} from "./lib/Pqc.sol";

/// @title AbadiFund
/// @notice An endowment (inspired by the waqf pattern) whose gift can never be spent, and whose benefit is paid out
/// only when two of three trustees sign with post-quantum keys.
///
/// - `endow` adds to the principal. Nothing in this contract can send the principal anywhere: every release must
///   leave at least `principal` in the contract.
/// - `give` (and any plain EVM transfer) adds spendable income.
/// - From the Native lane (QoreX), a gift is one transaction with two messages: a bank `MsgSend` of QOR to this
///   contract's address, then a `MsgCrossVMCall` into `endowPending` or `givePending`, which books whatever arrived
///   and is not yet booked. The chain refuses `funds` on a cross-VM call into the EVM lane ("send them separately"),
///   so this is how a wallet that only signs Native transactions can give (decision 0001).
/// - `release` pays income to a recipient for a stated purpose. It needs ML-DSA-87 signatures from two different
///   trustees, each read from the chain's key registry (`pqcKeyStatus`: registered, ML-DSA-87, 2,592 bytes,
///   possession proven) and checked with `pqcVerify`. The signed message is a QoreSign message-signing-v1 message,
///   `"qorechain-msg-v1|" + nativeChainId + "|" + data`, where `data` is "0x" and the 64 hex digits of keccak256 of
///   the release payload (domain, EVM chain id, this contract, nonce, recipient, amount, purpose hash). QoreX's
///   `signArbitrary(nativeChainId, signer, data)` makes exactly that signature. The nonce moves on every release, so
///   a signature works once.
/// - Each epoch at most `rateBps` of the principal (as it stood at the epoch's first release) can be released, even
///   when all three trustees agree.
/// @dev No owner, no pause, no upgrade, no way to change the trustees. A defect means a new deployment. The message
/// format follows SisirSealV2 (github.com/aimanmalib/sisir, Apache-2.0, same author).
contract AbadiFund {
    /// Domain tag at the start of every release payload.
    string public constant DOMAIN = "Abadi:release:v1";
    /// Domain of the ML-DSA-87 part of a QoreSign message signature (message-signing-v1).
    string public constant MESSAGE_PREFIX = "qorechain-msg-v1|";
    uint256 public constant MAX_PURPOSE_LENGTH = 160;
    uint256 internal constant BPS = 10_000;

    /// The Native chain id the trustees' wallets sign for, e.g. `qorechain-diana`.
    string public nativeChainId;
    address public immutable trustee0;
    address public immutable trustee1;
    address public immutable trustee2;
    /// Share of the principal that may be released per epoch, in basis points.
    uint256 public immutable rateBps;
    /// Epoch length in seconds.
    uint256 public immutable epochLength;

    /// Sum of all endowments. Never decreases, never leaves.
    uint256 public principal;
    /// Spendable income: gifts booked as income, less releases. Never more than the balance above the principal.
    uint256 public income;
    /// Sum of all gifts booked as income.
    uint256 public totalGiven;
    /// Sum of all releases.
    uint256 public totalReleased;
    /// The nonce the next release's signatures must carry.
    uint256 public nonce;
    uint256 public donationCount;

    /// One booked gift. Kept in storage as well as in events: events of calls made from the Native lane are not
    /// served by the EVM log index (measured on diana, 2 December 2026), so the ledger reads these records.
    struct Gift {
        address donor;
        uint256 amount;
        bytes32 note;
        bool principal;
        uint64 blockNumber;
        uint64 timestamp;
    }

    /// One release. `id` equals the nonce its signatures carried.
    struct Payout {
        address to;
        uint256 amount;
        bytes32 purposeHash;
        address signerA;
        address signerB;
        uint64 blockNumber;
        uint64 timestamp;
        string purpose;
    }

    Gift[] private _gifts;
    Payout[] private _payouts;

    /// The epoch the counters below belong to, its cap and what was released in it.
    uint256 public currentEpoch;
    uint256 public epochCap;
    uint256 public releasedInEpoch;

    event Endowed(uint256 indexed id, address indexed donor, uint256 amount, bytes32 note, uint256 principalAfter);
    event Given(uint256 indexed id, address indexed donor, uint256 amount, bytes32 note);
    event Released(
        uint256 indexed nonce,
        address indexed to,
        uint256 amount,
        bytes32 purposeHash,
        address signerA,
        address signerB,
        string purpose
    );

    error BadChainId();
    error BadSettings();
    error ZeroAmount();
    error ZeroRecipient();
    error BadPurpose();
    error NotTrustee(address account);
    error DuplicateSigner(address account);
    /// The release would take more than the epoch allows.
    error OverRate(uint256 requested, uint256 allowed);
    /// The release would dip into the principal.
    error PrincipalLocked(uint256 requested, uint256 available);
    error TransferFailed();
    /// Nothing has arrived that is not booked yet.
    error NothingPending();

    constructor(string memory nativeChainId_, address[3] memory trustees_, uint256 rateBps_, uint256 epochLength_) {
        bytes memory id = bytes(nativeChainId_);
        bool ok = id.length > 0;
        for (uint256 i = 0; i < id.length; i++) {
            bytes1 c = id[i];
            ok = ok
                && ((c >= "a" && c <= "z")
                    || (c >= "A" && c <= "Z")
                    || (c >= "0" && c <= "9")
                    || c == "."
                    || c == "_"
                    || c == "-");
        }
        if (!ok) revert BadChainId();
        if (
            trustees_[0] == address(0) || trustees_[1] == address(0) || trustees_[2] == address(0)
                || trustees_[0] == trustees_[1] || trustees_[0] == trustees_[2] || trustees_[1] == trustees_[2]
        ) revert BadSettings();
        if (rateBps_ == 0 || rateBps_ > BPS || epochLength_ == 0) revert BadSettings();
        nativeChainId = nativeChainId_;
        trustee0 = trustees_[0];
        trustee1 = trustees_[1];
        trustee2 = trustees_[2];
        rateBps = rateBps_;
        epochLength = epochLength_;
    }

    // ---------------------------------------------------------------- gifts

    /// @notice Add to the principal. It stays in this contract for good.
    /// @param note keccak256 of a public note (or zero).
    function endow(bytes32 note) external payable {
        if (msg.value == 0) revert ZeroAmount();
        _bookPrincipal(msg.sender, msg.value, note);
    }

    /// @notice Add spendable income, released by the trustees within the rate.
    function give(bytes32 note) external payable {
        if (msg.value == 0) revert ZeroAmount();
        _bookIncome(msg.sender, msg.value, note);
    }

    /// Plain EVM transfers are income.
    receive() external payable {
        _bookIncome(msg.sender, msg.value, bytes32(0));
    }

    /// @notice Book QOR that arrived by bank transfer as principal, credited to the caller. Send the transfer and
    /// this call in one transaction: anything unbooked can be booked by whoever calls first.
    function endowPending(bytes32 note) external {
        uint256 amount = pending();
        if (amount == 0) revert NothingPending();
        _bookPrincipal(msg.sender, amount, note);
    }

    /// @notice Book QOR that arrived by bank transfer as income, credited to the caller (same rule as endowPending).
    function givePending(bytes32 note) external {
        uint256 amount = pending();
        if (amount == 0) revert NothingPending();
        _bookIncome(msg.sender, amount, note);
    }

    function _bookPrincipal(address donor, uint256 amount, bytes32 note) private {
        principal += amount;
        _gifts.push(Gift(donor, amount, note, true, uint64(block.number), uint64(block.timestamp)));
        emit Endowed(donationCount++, donor, amount, note, principal);
    }

    function _bookIncome(address donor, uint256 amount, bytes32 note) private {
        income += amount;
        totalGiven += amount;
        _gifts.push(Gift(donor, amount, note, false, uint64(block.number), uint64(block.timestamp)));
        emit Given(donationCount++, donor, amount, note);
    }

    // -------------------------------------------------------------- release

    /// @notice Pay `amount` of income to `to` for `purpose`, signed by two different trustees.
    /// @param signers Two trustee addresses, in any order.
    /// @param sigs Their ML-DSA-87 signatures of `releaseMessage(to, amount, keccak256(purpose))`.
    function release(
        address to,
        uint256 amount,
        string calldata purpose,
        address[2] calldata signers,
        bytes[2] calldata sigs
    ) external {
        _checkTerms(to, amount, bytes(purpose).length, signers);
        bytes32 purposeHash = keccak256(bytes(purpose));
        {
            bytes memory message = releaseMessage(to, amount, purposeHash);
            Pqc.requireSignature(signers[0], message, sigs[0]);
            Pqc.requireSignature(signers[1], message, sigs[1]);
        }
        releasedInEpoch += amount;
        totalReleased += amount;
        income -= amount;
        _payouts.push(
            Payout(
                to, amount, purposeHash, signers[0], signers[1], uint64(block.number), uint64(block.timestamp), purpose
            )
        );
        emit Released(nonce++, to, amount, purposeHash, signers[0], signers[1], purpose);
        (bool sent,) = to.call{value: amount}("");
        if (!sent) revert TransferFailed();
    }

    /// Everything but the signatures, cheapest first; also rolls the epoch.
    function _checkTerms(address to, uint256 amount, uint256 purposeLength, address[2] calldata signers) private {
        if (to == address(0)) revert ZeroRecipient();
        if (amount == 0) revert ZeroAmount();
        if (purposeLength == 0 || purposeLength > MAX_PURPOSE_LENGTH) revert BadPurpose();
        if (!isTrustee(signers[0])) revert NotTrustee(signers[0]);
        if (!isTrustee(signers[1])) revert NotTrustee(signers[1]);
        if (signers[0] == signers[1]) revert DuplicateSigner(signers[0]);
        uint256 avail = available();
        if (amount > avail) revert PrincipalLocked(amount, avail);
        _roll();
        uint256 allowed = epochCap - releasedInEpoch;
        if (amount > allowed) revert OverRate(amount, allowed);
    }

    // ---------------------------------------------------------------- views

    /// Gift `id` (0 … donationCount − 1).
    function gift(uint256 id) external view returns (Gift memory) {
        return _gifts[id];
    }

    /// Release `id` (0 … nonce − 1).
    function payout(uint256 id) external view returns (Payout memory) {
        return _payouts[id];
    }

    function trustees() external view returns (address[3] memory) {
        return [trustee0, trustee1, trustee2];
    }

    function isTrustee(address account) public view returns (bool) {
        return account == trustee0 || account == trustee1 || account == trustee2;
    }

    /// True when `account` has a registered, possession-proven ML-DSA-87 key.
    function isQuantumReady(address account) external view returns (bool) {
        return Pqc.isQuantumReady(account);
    }

    /// Income that may be released.
    function available() public view returns (uint256) {
        return income;
    }

    /// QOR that arrived by bank transfer and is not booked yet.
    function pending() public view returns (uint256) {
        return address(this).balance - principal - income;
    }

    /// What `release` could pay now: the smaller of the epoch's remaining allowance and the income.
    function releasableNow() external view returns (uint256 allowance, uint256 spendable) {
        uint256 e = block.timestamp / epochLength;
        allowance = e == currentEpoch ? epochCap - releasedInEpoch : (principal * rateBps) / BPS;
        spendable = available();
    }

    /// What the release signatures commit to: domain, EVM chain, this contract, nonce, recipient, amount, purpose.
    function releasePayload(address to, uint256 amount, bytes32 purposeHash) public view returns (bytes memory) {
        return abi.encodePacked(DOMAIN, block.chainid, address(this), nonce, to, amount, purposeHash);
    }

    /// The text a trustee's wallet signs (`data` of `signArbitrary`): "0x" + 64 hex digits of keccak256(payload).
    function releaseData(address to, uint256 amount, bytes32 purposeHash) public view returns (string memory) {
        return _hex(keccak256(releasePayload(to, amount, purposeHash)));
    }

    /// The bytes each trustee's ML-DSA-87 key signs for this release.
    function releaseMessage(address to, uint256 amount, bytes32 purposeHash) public view returns (bytes memory) {
        return qoreSignMessage(bytes(releaseData(to, amount, purposeHash)));
    }

    /// QoreSign message-signing-v1: `"qorechain-msg-v1|" + nativeChainId + "|"` then the data.
    function qoreSignMessage(bytes memory data) public view returns (bytes memory) {
        return bytes.concat(bytes(MESSAGE_PREFIX), bytes(nativeChainId), "|", data);
    }

    // -------------------------------------------------------------- private

    function _roll() private {
        uint256 e = block.timestamp / epochLength;
        if (e != currentEpoch) {
            currentEpoch = e;
            releasedInEpoch = 0;
            epochCap = (principal * rateBps) / BPS;
        }
    }

    function _hex(bytes32 value) private pure returns (string memory) {
        bytes memory digits = "0123456789abcdef";
        bytes memory out = new bytes(66);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < 32; i++) {
            uint8 b = uint8(value[i]);
            out[2 + 2 * i] = digits[b >> 4];
            out[3 + 2 * i] = digits[b & 0x0f];
        }
        return string(out);
    }
}
