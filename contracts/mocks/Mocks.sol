// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockPoolManager {
    mapping(bytes32 => bytes32) public extsload;
    event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee);
    function swap(bytes32 id, uint160 sqrtP, int24 tick) external {
        extsload[keccak256(abi.encode(id, uint256(6)))] = bytes32(uint256(sqrtP));
        emit Swap(id, msg.sender, 0, 0, sqrtP, 0, tick, 0);
    }
}
contract MockERC20 is ERC20 {
    uint8 d; uint256 public feeBps;
    constructor(string memory s, uint8 _d) ERC20(s, s) { d = _d; }
    function decimals() public view override returns (uint8) { return d; }
    function mint(address to, uint256 a) external { _mint(to, a); }
    function setFee(uint256 f) external { feeBps = f; }
    function _update(address from, address to, uint256 v) internal override {
        uint256 f = from != address(0) && to != address(0) ? v * feeBps / 10000 : 0;
        if (f > 0) super._update(from, address(0), f);
        super._update(from, to, v - f);
    }
}
contract MockV3Pool {
    address public token0; address public token1; uint24 public fee = 3000;
    uint160 public sqrtP; int24 public twap; uint16 public card = 1800;
    constructor(address a, address b) { (token0, token1) = a < b ? (a, b) : (b, a); }
    function set(uint160 s, int24 t) external { sqrtP = s; twap = t; }
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool) {
        return (sqrtP, twap, 0, card, card, 0, true);
    }
    function observe(uint32[] calldata a) external view returns (int56[] memory c, uint160[] memory l) {
        c = new int56[](2); l = new uint160[](2);
        c[1] = int56(twap) * int56(uint56(a[0]));
    }
}
contract MockV3Factory {
    mapping(bytes32 => address) p;
    function set(address a, address b, address pool) external {
        p[keccak256(abi.encode(a, b))] = pool; p[keccak256(abi.encode(b, a))] = pool;
    }
    function getPool(address a, address b, uint24) external view returns (address) { return p[keccak256(abi.encode(a, b))]; }
}
contract MockV2Pair {
    address public token0; address public token1;
    uint112 r0; uint112 r1; uint32 last; uint256 public price0CumulativeLast; uint256 public price1CumulativeLast;
    constructor(address a, address b) { (token0, token1) = a < b ? (a, b) : (b, a); }
    function sync(uint112 a, uint112 b) external {
        unchecked {
            uint32 dt = uint32(block.timestamp) - last;
            if (r0 > 0) {
                price0CumulativeLast += ((uint256(r1) << 112) / r0) * dt;
                price1CumulativeLast += ((uint256(r0) << 112) / r1) * dt;
            }
        }
        r0 = a; r1 = b; last = uint32(block.timestamp);
    }
    function getReserves() external view returns (uint112, uint112, uint32) { return (r0, r1, last); }
}
contract MockV2Factory {
    mapping(bytes32 => address) p;
    function set(address a, address b, address pool) external {
        p[keccak256(abi.encode(a, b))] = pool; p[keccak256(abi.encode(b, a))] = pool;
    }
    function getPair(address a, address b) external view returns (address) { return p[keccak256(abi.encode(a, b))]; }
}
