// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// Price source for one DEX family. `pool` is always a pool of that DEX.
interface IOracle {
    /// @return safe  min(TWAP, spot): used when a user takes risk (borrow, withdraw collateral)
    /// @return fair  TWAP: used for liquidations, so one-block price spikes cannot liquidate
    function quote(address pool, address base, uint256 amount) external view returns (uint256 safe, uint256 fair);
    function validate(address pool, address tokenA, address tokenB) external view returns (bool);
    function poke(address pool) external;
}

interface IV3Factory { function getPool(address, address, uint24) external view returns (address); }
interface IV3Pool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function fee() external view returns (uint24);
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
    function observe(uint32[] calldata) external view returns (int56[] memory, uint160[] memory);
}

contract UniV3TwapOracle is IOracle {
    uint32 public constant WINDOW = 30 minutes;
    /// Ink has 1s blocks: the ring buffer must be able to hold a full window.
    uint16 public constant MIN_CARDINALITY = 1800;
    IV3Factory public immutable factory;

    constructor(address f) { factory = IV3Factory(f); }

    function validate(address pool, address a, address b) external view returns (bool) {
        if (factory.getPool(a, b, IV3Pool(pool).fee()) != pool) return false;
        (,,,, uint16 next,,) = IV3Pool(pool).slot0();
        return next >= MIN_CARDINALITY;
    }

    function poke(address) external {}

    function twapTick(address pool) public view returns (int24 tick) {
        uint32[] memory ago = new uint32[](2);
        ago[0] = WINDOW;
        (int56[] memory c,) = IV3Pool(pool).observe(ago); // reverts if history is too short
        int56 d = c[1] - c[0];
        tick = int24(d / int56(uint56(WINDOW)));
        if (d < 0 && d % int56(uint56(WINDOW)) != 0) tick--;
    }

    function quote(address pool, address base, uint256 amount) external view returns (uint256 safe, uint256 fair) {
        bool zeroForOne = IV3Pool(pool).token0() == base;
        require(zeroForOne || IV3Pool(pool).token1() == base, "base not in pool");
        (uint160 spotSqrt,,,,,,) = IV3Pool(pool).slot0();
        fair = _convert(sqrtRatioAtTick(twapTick(pool)), amount, zeroForOne);
        safe = Math.min(fair, _convert(spotSqrt, amount, zeroForOne));
    }

    function _convert(uint160 s, uint256 amount, bool zeroForOne) internal pure returns (uint256) {
        if (s <= type(uint128).max) {
            uint256 r = uint256(s) * s; // Q192
            return zeroForOne ? Math.mulDiv(r, amount, 1 << 192) : Math.mulDiv(1 << 192, amount, r);
        }
        uint256 r128 = Math.mulDiv(s, s, 1 << 64);
        return zeroForOne ? Math.mulDiv(r128, amount, 1 << 128) : Math.mulDiv(1 << 128, amount, r128);
    }

    /// Port of Uniswap v3 TickMath.getSqrtRatioAtTick.
    function sqrtRatioAtTick(int24 tick) public pure returns (uint160) {
        unchecked {
            uint256 a = tick < 0 ? uint256(-int256(tick)) : uint256(int256(tick));
            require(a <= 887272, "tick");
            uint256 r = a & 0x1 != 0 ? 0xfffcb933bd6fad37aa2d162d1a594001 : 0x100000000000000000000000000000000;
            if (a & 0x2 != 0) r = (r * 0xfff97272373d413259a46990580e213a) >> 128;
            if (a & 0x4 != 0) r = (r * 0xfff2e50f5f656932ef12357cf3c7fdcc) >> 128;
            if (a & 0x8 != 0) r = (r * 0xffe5caca7e10e4e61c3624eaa0941cd0) >> 128;
            if (a & 0x10 != 0) r = (r * 0xffcb9843d60f6159c9db58835c926644) >> 128;
            if (a & 0x20 != 0) r = (r * 0xff973b41fa98c081472e6896dfb254c0) >> 128;
            if (a & 0x40 != 0) r = (r * 0xff2ea16466c96a3843ec78b326b52861) >> 128;
            if (a & 0x80 != 0) r = (r * 0xfe5dee046a99a2a811c461f1969c3053) >> 128;
            if (a & 0x100 != 0) r = (r * 0xfcbe86c7900a88aedcffc83b479aa3a4) >> 128;
            if (a & 0x200 != 0) r = (r * 0xf987a7253ac413176f2b074cf7815e54) >> 128;
            if (a & 0x400 != 0) r = (r * 0xf3392b0822b70005940c7a398e4b70f3) >> 128;
            if (a & 0x800 != 0) r = (r * 0xe7159475a2c29b7443b29c7fa6e889d9) >> 128;
            if (a & 0x1000 != 0) r = (r * 0xd097f3bdfd2022b8845ad8f792aa5825) >> 128;
            if (a & 0x2000 != 0) r = (r * 0xa9f746462d870fdf8a65dc1f90e061e5) >> 128;
            if (a & 0x4000 != 0) r = (r * 0x70d869a156d2a1b890bb3df62baf32f7) >> 128;
            if (a & 0x8000 != 0) r = (r * 0x31be135f97d08fd981231505542fcfa6) >> 128;
            if (a & 0x10000 != 0) r = (r * 0x9aa508b5b7a84e1c677de54f3e99bc9) >> 128;
            if (a & 0x20000 != 0) r = (r * 0x5d6af8dedb81196699c329225ee604) >> 128;
            if (a & 0x40000 != 0) r = (r * 0x2216e584f5fa1ea926041bedfe98) >> 128;
            if (a & 0x80000 != 0) r = (r * 0x48a170391f7dc42444e8fa2) >> 128;
            if (tick > 0) r = type(uint256).max / r;
            return uint160((r >> 32) + (r % (1 << 32) == 0 ? 0 : 1));
        }
    }
}

interface IV2Factory { function getPair(address, address) external view returns (address); }
interface IV2Pair {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function getReserves() external view returns (uint112, uint112, uint32);
    function price0CumulativeLast() external view returns (uint256);
    function price1CumulativeLast() external view returns (uint256);
}

/// TWAP for Uniswap-v2 style pairs. Someone has to `poke` at least every few hours;
/// markets do it on every interaction. Fails closed when history is stale.
contract UniV2TwapOracle is IOracle {
    uint256 public constant PERIOD = 30 minutes;
    uint256 public constant MAX_WINDOW = 6 hours;
    IV2Factory public immutable factory;

    struct Obs { uint256 time; uint256 c0; uint256 c1; }
    mapping(address => Obs) public older;
    mapping(address => Obs) public newer;

    constructor(address f) { factory = IV2Factory(f); }

    function validate(address pool, address a, address b) external view returns (bool) {
        return factory.getPair(a, b) == pool && pool != address(0);
    }

    function _current(address pool) internal view returns (Obs memory o, uint112 r0, uint112 r1) {
        uint32 last;
        (r0, r1, last) = IV2Pair(pool).getReserves();
        require(r0 > 0 && r1 > 0, "empty pair");
        o.time = block.timestamp;
        o.c0 = IV2Pair(pool).price0CumulativeLast();
        o.c1 = IV2Pair(pool).price1CumulativeLast();
        unchecked {
            uint32 dt = uint32(block.timestamp) - last;
            o.c0 += ((uint256(r1) << 112) / r0) * dt;
            o.c1 += ((uint256(r0) << 112) / r1) * dt;
        }
    }

    function poke(address pool) external {
        if (block.timestamp - newer[pool].time < PERIOD) return;
        (Obs memory o,,) = _current(pool);
        older[pool] = newer[pool];
        newer[pool] = o;
    }

    function quote(address pool, address base, uint256 amount) external view returns (uint256 safe, uint256 fair) {
        bool zeroForOne = IV2Pair(pool).token0() == base;
        require(zeroForOne || IV2Pair(pool).token1() == base, "base not in pool");
        (Obs memory cur, uint112 r0, uint112 r1) = _current(pool);
        Obs memory ref = newer[pool];
        if (block.timestamp - ref.time < PERIOD) ref = older[pool];
        uint256 dt = block.timestamp - ref.time;
        require(ref.time != 0 && dt >= PERIOD && dt <= MAX_WINDOW, "oracle not ready: poke");
        uint256 avg;
        unchecked { avg = (zeroForOne ? cur.c0 - ref.c0 : cur.c1 - ref.c1) / dt; }
        fair = Math.mulDiv(avg, amount, 1 << 112);
        uint256 spot = zeroForOne ? Math.mulDiv(amount, r1, r0) : Math.mulDiv(amount, r0, r1);
        safe = Math.min(fair, spot);
    }
}
