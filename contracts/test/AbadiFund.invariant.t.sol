// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {QoreTest} from "./mocks/QoreTest.sol";
import {AbadiFund} from "../src/AbadiFund.sol";

/// Drives the fund with gifts, honest releases, forged releases, replays and time.
contract Handler is QoreTest {
    AbadiFund public fund;
    address[3] internal ts;
    address public constant SCHOOL = address(0x5C001);
    uint256 public forgedAccepted;
    uint256 public replayAccepted;
    uint256 public releases;
    uint256 public endowed;
    /// Largest amount released in any one epoch, and the cap of that epoch.
    mapping(uint256 => uint256) public releasedIn;
    bool public overCap;
    bytes[2] internal lastSigs;
    address[2] internal lastSigners;
    uint256 internal lastAmount;

    constructor(AbadiFund f, address[3] memory t) {
        fund = f;
        ts = t;
        vm.deal(address(this), 1e30);
    }

    function endow(uint256 amount) external {
        amount = bound(amount, 1, 1000 ether);
        fund.endow{value: amount}(bytes32(0));
        endowed += amount;
    }

    /// A bank transfer followed by endowPending or givePending, as a QoreX gift does.
    function bankGift(uint256 amount, bool asPrincipal) external {
        amount = bound(amount, 1, 100 ether);
        vm.deal(address(fund), address(fund).balance + amount);
        if (asPrincipal) {
            fund.endowPending(bytes32(0));
            endowed += amount;
        } else {
            fund.givePending(bytes32(0));
        }
    }

    function give(uint256 amount) external {
        amount = bound(amount, 1, 50 ether);
        fund.give{value: amount}(bytes32(0));
    }

    function release(uint256 a, uint256 b, uint256 amount, bool forge) external {
        a = a % 3;
        b = b % 3;
        if (a == b) b = (b + 1) % 3;
        amount = bound(amount, 1, 20 ether);
        bytes memory m = fund.releaseMessage(SCHOOL, amount, keccak256("purpose"));
        bytes[2] memory s = [_sign(a + 1, m), _sign(forge ? 99 : b + 1, m)];
        address[2] memory who = [ts[a], ts[b]];
        try fund.release(SCHOOL, amount, "purpose", who, s) {
            if (forge) forgedAccepted++;
            releases++;
            uint256 e = block.timestamp / fund.epochLength();
            releasedIn[e] += amount;
            if (releasedIn[e] > fund.epochCap()) overCap = true;
            lastSigs = s;
            lastSigners = who;
            lastAmount = amount;
        } catch {}
    }

    function replay() external {
        if (lastAmount == 0) return;
        try fund.release(SCHOOL, lastAmount, "purpose", lastSigners, lastSigs) {
            replayAccepted++;
        } catch {}
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 0, 3 hours));
    }

    receive() external payable {}
}

contract AbadiFundInvariantTest is QoreTest {
    AbadiFund fund;
    Handler handler;

    function setUp() public {
        _installMocks();
        vm.warp(1_764_633_600);
        address[3] memory t = [address(0x7001), address(0x7002), address(0x7003)];
        for (uint256 i; i < 3; ++i) {
            _giveKey(t[i], i + 1);
        }
        fund = new AbadiFund("qorechain-diana", t, 100, 1 hours);
        handler = new Handler(fund, t);
        targetContract(address(handler));
    }

    /// The principal never leaves: the balance always covers it, and it equals the sum of endowments.
    function invariant_principalNeverLeaves() public view {
        assertGe(address(fund).balance, fund.principal() + fund.income());
        assertEq(fund.principal(), handler.endowed());
    }

    /// Releases in any epoch never exceed that epoch's cap, and the cap never exceeds the rate of the principal.
    function invariant_epochReleasesWithinRate() public view {
        assertFalse(handler.overCap());
        assertLe(fund.releasedInEpoch(), fund.epochCap());
        assertLe(fund.epochCap(), (fund.principal() * fund.rateBps()) / 10_000);
    }

    /// A forged second signature or a replayed pair never pays.
    function invariant_noForgeryOrReplay() public view {
        assertEq(handler.forgedAccepted(), 0);
        assertEq(handler.replayAccepted(), 0);
    }

    /// Every release moved the nonce, and money out equals the school's balance.
    function invariant_accounting() public view {
        assertEq(fund.nonce(), handler.releases());
        assertEq(fund.totalReleased(), handler.SCHOOL().balance);
        uint256 sum;
        for (uint256 i; i < fund.nonce(); ++i) {
            sum += fund.payout(i).amount;
        }
        assertEq(sum, fund.totalReleased());
    }
}
