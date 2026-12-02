// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {QoreTest} from "./mocks/QoreTest.sol";
import {AbadiFund} from "../src/AbadiFund.sol";
import {Pqc} from "../src/lib/Pqc.sol";

contract AbadiFundTest is QoreTest {
    AbadiFund fund;
    address t0 = address(0x7001);
    address t1 = address(0x7002);
    address t2 = address(0x7003);
    address stranger = address(0xBAD);
    address school = address(0x5C001);
    address donor = address(0xD0D0);
    uint256 constant RATE = 100; // 1 % per epoch
    uint256 constant EPOCH = 1 hours;
    string constant PURPOSE = "Textbooks for Year 3, December 2026";

    function setUp() public {
        _installMocks();
        vm.warp(1_764_633_600);
        _giveKey(t0, 1);
        _giveKey(t1, 2);
        _giveKey(t2, 3);
        _giveKey(stranger, 9);
        fund = new AbadiFund("qorechain-diana", [t0, t1, t2], RATE, EPOCH);
        vm.deal(donor, 1000 ether);
    }

    function _seed(uint256 endowment, uint256 income) internal {
        vm.startPrank(donor);
        if (endowment > 0) fund.endow{value: endowment}(keccak256("seed"));
        if (income > 0) fund.give{value: income}(bytes32(0));
        vm.stopPrank();
    }

    function _sigs(uint256 seedA, uint256 seedB, address to, uint256 amount, string memory purpose)
        internal
        view
        returns (bytes[2] memory s)
    {
        bytes memory m = fund.releaseMessage(to, amount, keccak256(bytes(purpose)));
        s[0] = _sign(seedA, m);
        s[1] = _sign(seedB, m);
    }

    // ------------------------------------------------------------ settings

    function test_constructorRefusesBadSettings() public {
        vm.expectRevert(AbadiFund.BadChainId.selector);
        new AbadiFund("qorechain|diana", [t0, t1, t2], RATE, EPOCH);
        vm.expectRevert(AbadiFund.BadChainId.selector);
        new AbadiFund("", [t0, t1, t2], RATE, EPOCH);
        vm.expectRevert(AbadiFund.BadSettings.selector);
        new AbadiFund("qorechain-diana", [t0, t0, t2], RATE, EPOCH);
        vm.expectRevert(AbadiFund.BadSettings.selector);
        new AbadiFund("qorechain-diana", [t0, t1, address(0)], RATE, EPOCH);
        vm.expectRevert(AbadiFund.BadSettings.selector);
        new AbadiFund("qorechain-diana", [t0, t1, t2], 0, EPOCH);
        vm.expectRevert(AbadiFund.BadSettings.selector);
        new AbadiFund("qorechain-diana", [t0, t1, t2], 10_001, EPOCH);
        vm.expectRevert(AbadiFund.BadSettings.selector);
        new AbadiFund("qorechain-diana", [t0, t1, t2], RATE, 0);
    }

    function test_trustees() public view {
        address[3] memory ts = fund.trustees();
        assertEq(ts[0], t0);
        assertEq(ts[1], t1);
        assertEq(ts[2], t2);
        assertTrue(fund.isTrustee(t1));
        assertFalse(fund.isTrustee(stranger));
        assertTrue(fund.isQuantumReady(t0));
        assertFalse(fund.isQuantumReady(school));
    }

    // -------------------------------------------------------- QoreSign v1

    /// Both cases of the official QoreSign message-signing-v1 vectors (qorechain/qoresign, Apache-2.0).
    function test_qoreSignMessageMatchesOfficialVectors() public view {
        assertEq(
            fund.qoreSignMessage(hex"417070726f7665206578706f7274206f66207265706f727420323032362d3130"),
            hex"716f7265636861696e2d6d73672d76317c716f7265636861696e2d6469616e617c417070726f7665206578706f7274206f66207265706f727420323032362d3130"
        );
        assertEq(
            fund.qoreSignMessage(hex"000102feff"),
            hex"716f7265636861696e2d6d73672d76317c716f7265636861696e2d6469616e617c000102feff"
        );
    }

    function test_releaseDataIsHexOfPayloadHash() public view {
        bytes32 ph = keccak256(bytes(PURPOSE));
        string memory data = fund.releaseData(school, 1 ether, ph);
        assertEq(bytes(data).length, 66);
        assertEq(data, vm.toString(keccak256(fund.releasePayload(school, 1 ether, ph))));
        assertEq(
            fund.releasePayload(school, 1 ether, ph),
            abi.encodePacked("Abadi:release:v1", block.chainid, address(fund), uint256(0), school, uint256(1 ether), ph)
        );
    }

    // --------------------------------------------------------------- gifts

    function test_endowGiveAndPlainTransfer() public {
        vm.prank(donor);
        vm.expectEmit(true, true, false, true);
        emit AbadiFund.Endowed(0, donor, 10 ether, keccak256("n"), 10 ether);
        fund.endow{value: 10 ether}(keccak256("n"));
        vm.prank(donor);
        fund.give{value: 2 ether}(bytes32(0));
        vm.prank(donor);
        (bool ok,) = address(fund).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(fund.principal(), 10 ether);
        assertEq(fund.totalGiven(), 3 ether);
        assertEq(fund.available(), 3 ether);
        assertEq(fund.donationCount(), 3);
    }

    /// A bank transfer (simulated with vm.deal) booked by endowPending or givePending, as QoreX gifts are.
    function test_bankTransferBookedAsPrincipalOrIncome() public {
        vm.deal(address(fund), 3 ether);
        assertEq(fund.pending(), 3 ether);
        vm.prank(donor);
        vm.expectEmit(true, true, false, true);
        emit AbadiFund.Endowed(0, donor, 3 ether, keccak256("waqf"), 3 ether);
        fund.endowPending(keccak256("waqf"));
        assertEq(fund.principal(), 3 ether);
        assertEq(fund.pending(), 0);
        vm.deal(address(fund), 4 ether);
        vm.prank(donor);
        fund.givePending(bytes32(0));
        assertEq(fund.income(), 1 ether);
        assertEq(fund.totalGiven(), 1 ether);
        vm.expectRevert(AbadiFund.NothingPending.selector);
        fund.endowPending(bytes32(0));
        vm.expectRevert(AbadiFund.NothingPending.selector);
        fund.givePending(bytes32(0));
    }

    /// Unbooked QOR is not spendable: releases draw on booked income only.
    function test_pendingIsNotSpendable() public {
        _seed(100 ether, 0);
        vm.deal(address(fund), 105 ether);
        bytes[2] memory pre = _sigs(1, 2, school, 0.5 ether, PURPOSE);
        vm.expectRevert(abi.encodeWithSelector(AbadiFund.PrincipalLocked.selector, 0.5 ether, 0));
        fund.release(school, 0.5 ether, PURPOSE, [t0, t1], pre);
    }

    function test_zeroGiftsRefused() public {
        vm.expectRevert(AbadiFund.ZeroAmount.selector);
        fund.endow(bytes32(0));
        vm.expectRevert(AbadiFund.ZeroAmount.selector);
        fund.give(bytes32(0));
    }

    // ------------------------------------------------------------- release

    function test_releaseWithTwoTrustees() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 3, school, 0.5 ether, PURPOSE);
        vm.expectEmit(true, true, false, true);
        emit AbadiFund.Released(0, school, 0.5 ether, keccak256(bytes(PURPOSE)), t0, t2, PURPOSE);
        vm.prank(stranger); // anyone may submit; the signatures authorise
        fund.release(school, 0.5 ether, PURPOSE, [t0, t2], s);
        assertEq(school.balance, 0.5 ether);
        assertEq(fund.nonce(), 1);
        assertEq(fund.totalReleased(), 0.5 ether);
        assertEq(fund.releasedInEpoch(), 0.5 ether);
        assertEq(fund.epochCap(), 1 ether);
        assertEq(address(fund).balance, 104.5 ether);
        assertEq(fund.principal(), 100 ether);
        AbadiFund.Payout memory p = fund.payout(0);
        assertEq(p.to, school);
        assertEq(p.amount, 0.5 ether);
        assertEq(p.signerA, t0);
        assertEq(p.signerB, t2);
        assertEq(p.purpose, PURPOSE);
        assertEq(p.blockNumber, block.number);
        AbadiFund.Gift memory g = fund.gift(1);
        assertEq(g.donor, donor);
        assertEq(g.amount, 5 ether);
        assertFalse(g.principal);
        assertTrue(fund.gift(0).principal);
    }

    function test_anyTwoTrusteesInAnyOrder() public {
        _seed(100 ether, 5 ether);
        fund.release(school, 0.1 ether, PURPOSE, [t1, t0], _sigs(2, 1, school, 0.1 ether, PURPOSE));
        fund.release(school, 0.1 ether, PURPOSE, [t2, t1], _sigs(3, 2, school, 0.1 ether, PURPOSE));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t2], _sigs(1, 3, school, 0.1 ether, PURPOSE));
        assertEq(fund.nonce(), 3);
        assertEq(school.balance, 0.3 ether);
    }

    function test_replayRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t0));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }

    function test_forgedSignatureRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        s[1][0] = bytes1(uint8(s[1][0]) ^ 0xff); // one byte of trustee 1's signature changed
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t1));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }

    function test_signatureForOtherTermsRefused() public {
        _seed(100 ether, 5 ether);
        // Signed for 0.1 to the school, submitted as 0.2, or to a stranger, or with another purpose.
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t0));
        fund.release(school, 0.2 ether, PURPOSE, [t0, t1], s);
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t0));
        fund.release(stranger, 0.1 ether, PURPOSE, [t0, t1], s);
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t0));
        fund.release(school, 0.1 ether, "Something else", [t0, t1], s);
    }

    function test_unprefixedSignatureRefused() public {
        _seed(100 ether, 5 ether);
        bytes32 ph = keccak256(bytes(PURPOSE));
        bytes memory raw = bytes(fund.releaseData(school, 0.1 ether, ph)); // the data without the QoreSign prefix
        bytes[2] memory s = [_sign(1, raw), _sign(2, raw)];
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t0));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }

    function test_sameTrusteeTwiceRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 1, school, 0.1 ether, PURPOSE);
        vm.expectRevert(abi.encodeWithSelector(AbadiFund.DuplicateSigner.selector, t0));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t0], s);
    }

    function test_strangerRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 9, school, 0.1 ether, PURPOSE);
        vm.expectRevert(abi.encodeWithSelector(AbadiFund.NotTrustee.selector, stranger));
        fund.release(school, 0.1 ether, PURPOSE, [t0, stranger], s);
        vm.expectRevert(abi.encodeWithSelector(AbadiFund.NotTrustee.selector, stranger));
        fund.release(school, 0.1 ether, PURPOSE, [stranger, t0], s);
    }

    function test_overRateRefusedEvenWithAllThree() public {
        _seed(100 ether, 50 ether);
        // 1 % of 100 = 1 per epoch.
        {
            bytes[2] memory pre = _sigs(1, 2, school, 1.5 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(AbadiFund.OverRate.selector, 1.5 ether, 1 ether));
            fund.release(school, 1.5 ether, PURPOSE, [t0, t1], pre);
        }
        fund.release(school, 0.6 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 0.6 ether, PURPOSE));
        {
            bytes[2] memory pre = _sigs(2, 3, school, 0.6 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(AbadiFund.OverRate.selector, 0.6 ether, 0.4 ether));
            fund.release(school, 0.6 ether, PURPOSE, [t1, t2], pre);
        }
    }

    function test_rateResetsNextEpoch() public {
        _seed(100 ether, 50 ether);
        fund.release(school, 1 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 1 ether, PURPOSE));
        (uint256 allowance,) = fund.releasableNow();
        assertEq(allowance, 0);
        vm.warp(block.timestamp + EPOCH);
        (allowance,) = fund.releasableNow();
        assertEq(allowance, 1 ether);
        fund.release(school, 1 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 1 ether, PURPOSE));
        assertEq(school.balance, 2 ether);
    }

    function test_capSnapshotsPrincipalAtEpochsFirstRelease() public {
        _seed(100 ether, 50 ether);
        fund.release(school, 0.5 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 0.5 ether, PURPOSE));
        _seed(800 ether, 0); // a big endowment mid-epoch does not raise this epoch's cap
        {
            bytes[2] memory pre = _sigs(1, 2, school, 1 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(AbadiFund.OverRate.selector, 1 ether, 0.5 ether));
            fund.release(school, 1 ether, PURPOSE, [t0, t1], pre);
        }
        vm.warp(block.timestamp + EPOCH);
        fund.release(school, 9 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 9 ether, PURPOSE));
    }

    function test_principalLockedEvenWithinRate() public {
        _seed(100 ether, 0.2 ether);
        {
            bytes[2] memory pre = _sigs(1, 2, school, 0.5 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(AbadiFund.PrincipalLocked.selector, 0.5 ether, 0.2 ether));
            fund.release(school, 0.5 ether, PURPOSE, [t0, t1], pre);
        }
        fund.release(school, 0.2 ether, PURPOSE, [t0, t1], _sigs(1, 2, school, 0.2 ether, PURPOSE));
        assertEq(address(fund).balance, 100 ether);
        assertEq(fund.available(), 0);
    }

    /// Asking for the whole balance (principal included) names the principal lock, whatever the rate.
    function test_wholeBalanceRefusedAsPrincipalLocked() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory pre = _sigs(1, 2, school, 105 ether, PURPOSE);
        vm.expectRevert(abi.encodeWithSelector(AbadiFund.PrincipalLocked.selector, 105 ether, 5 ether));
        fund.release(school, 105 ether, PURPOSE, [t0, t1], pre);
    }

    function test_nothingReleasableWithoutPrincipal() public {
        _seed(0, 5 ether);
        {
            bytes[2] memory pre = _sigs(1, 2, school, 0.1 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(AbadiFund.OverRate.selector, 0.1 ether, 0));
            fund.release(school, 0.1 ether, PURPOSE, [t0, t1], pre);
        }
    }

    function test_trusteeWithoutRegisteredKeyRefused() public {
        _seed(100 ether, 5 ether);
        keys.setKey(t1, false, 0, "", false);
        {
            bytes[2] memory pre = _sigs(1, 2, school, 0.1 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(Pqc.KeyNotRegistered.selector, t1));
            fund.release(school, 0.1 ether, PURPOSE, [t0, t1], pre);
        }
    }

    function test_trusteeKeyWithoutPossessionProofRefused() public {
        _seed(100 ether, 5 ether);
        keys.setKey(t1, true, 1, _pubkey(2), false);
        {
            bytes[2] memory pre = _sigs(1, 2, school, 0.1 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(Pqc.KeyNotProven.selector, t1));
            fund.release(school, 0.1 ether, PURPOSE, [t0, t1], pre);
        }
    }

    function test_rotatedKeyIsUsed() public {
        _seed(100 ether, 5 ether);
        keys.setKey(t1, true, 1, _pubkey(22), true); // t1 rotated its key on chain
        {
            bytes[2] memory pre = _sigs(1, 2, school, 0.1 ether, PURPOSE);
            vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t1));
            fund.release(school, 0.1 ether, PURPOSE, [t0, t1], pre);
        }
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], _sigs(1, 22, school, 0.1 ether, PURPOSE));
    }

    function test_badSignatureLengthRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        s[0] = hex"00";
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignatureLength.selector, 1));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }

    function test_badArgumentsRefused() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        vm.expectRevert(AbadiFund.ZeroRecipient.selector);
        fund.release(address(0), 0.1 ether, PURPOSE, [t0, t1], s);
        vm.expectRevert(AbadiFund.ZeroAmount.selector);
        fund.release(school, 0, PURPOSE, [t0, t1], s);
        vm.expectRevert(AbadiFund.BadPurpose.selector);
        fund.release(school, 0.1 ether, "", [t0, t1], s);
        bytes memory long = new bytes(161);
        vm.expectRevert(AbadiFund.BadPurpose.selector);
        fund.release(school, 0.1 ether, string(long), [t0, t1], s);
    }

    function test_precompileMissingGivesNamedError() public {
        _seed(100 ether, 5 ether);
        bytes[2] memory s = _sigs(1, 2, school, 0.1 ether, PURPOSE);
        vm.etch(KEYS_ADDR, "");
        vm.expectRevert(Pqc.PqcUnavailable.selector);
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }

    function test_recipientThatRefusesPaymentRevertsWholeRelease() public {
        _seed(100 ether, 5 ether);
        address refuser = address(new Refuser());
        bytes[2] memory s = _sigs(1, 2, refuser, 0.1 ether, PURPOSE);
        vm.expectRevert(AbadiFund.TransferFailed.selector);
        fund.release(refuser, 0.1 ether, PURPOSE, [t0, t1], s);
        assertEq(fund.nonce(), 0);
    }

    // ---------------------------------------------------------------- fuzz

    /// Whatever the amount, a release either pays within both limits or changes nothing.
    function testFuzz_releaseRespectsBothLimits(uint256 endowment, uint256 income, uint256 amount) public {
        endowment = bound(endowment, 0, 500 ether);
        income = bound(income, 0, 500 ether);
        amount = bound(amount, 1, 1000 ether);
        _seed(endowment, income);
        uint256 cap = (endowment * RATE) / 10_000;
        bytes[2] memory s = _sigs(1, 2, school, amount, PURPOSE);
        try fund.release(school, amount, PURPOSE, [t0, t1], s) {
            assertLe(amount, cap);
            assertLe(amount, income);
            assertEq(school.balance, amount);
        } catch {
            assertTrue(amount > cap || amount > income);
            assertEq(school.balance, 0);
            assertEq(fund.nonce(), 0);
        }
        assertGe(address(fund).balance, fund.principal());
        assertEq(fund.principal(), endowment);
    }

    /// A signature made by any key other than the trustee's registered one is refused.
    function testFuzz_wrongKeyRefused(uint256 seed) public {
        vm.assume(seed != 2);
        _seed(100 ether, 5 ether);
        bytes memory m = fund.releaseMessage(school, 0.1 ether, keccak256(bytes(PURPOSE)));
        bytes[2] memory s = [_sign(1, m), _sign(seed, m)];
        vm.expectRevert(abi.encodeWithSelector(Pqc.BadSignature.selector, t1));
        fund.release(school, 0.1 ether, PURPOSE, [t0, t1], s);
    }
}

contract Refuser {
    receive() external payable {
        revert("no");
    }
}
