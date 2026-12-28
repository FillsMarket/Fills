// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Market} from "./Market.sol";
import {IOracle} from "./Oracles.sol";

/// Anyone can open a market. The oracle list and quote tokens are fixed at deployment.
contract Factory {
    address[] public markets;
    address[] public oracles;
    address[] public quotes;
    mapping(address => uint256) public minDepth; // per quote token; 0 = not a quote token
    mapping(address => bool) public isOracle;
    mapping(bytes32 => address) public marketFor;

    event MarketCreated(address indexed market, address indexed collateral, address indexed loan, address pool, uint8 tier);

    constructor(address[] memory _oracles, address[] memory _quotes, uint256[] memory _minDepths) {
        require(_quotes.length == _minDepths.length, "length");
        for (uint256 i; i < _oracles.length; i++) { isOracle[_oracles[i]] = true; oracles.push(_oracles[i]); }
        for (uint256 i; i < _quotes.length; i++) {
            require(_minDepths[i] > 0, "depth");
            minDepth[_quotes[i]] = _minDepths[i];
            quotes.push(_quotes[i]);
        }
    }

    function marketsLength() external view returns (uint256) { return markets.length; }

    /// tier 0 Meme (30/45%), 1 Standard (55/68%), 2 Major (75/83%).
    /// Higher tiers need a much deeper price pool.
    function createMarket(address collateral, address loan, address oracle, address pool, uint8 tier)
        external returns (address m)
    {
        require(collateral != loan && isOracle[oracle] && tier < 3, "bad params");
        address q = minDepth[loan] != 0 ? loan : collateral;
        require(minDepth[q] != 0, "one side must be a quote token");
        require(IOracle(oracle).validate(pool, collateral, loan), "pool not accepted");
        uint256 need = minDepth[q] * (tier == 0 ? 1 : tier == 1 ? 5 : 50);
        require(IERC20(q).balanceOf(pool) >= need, "pool too thin for tier");
        bytes32 key = keccak256(abi.encode(collateral, loan, pool, tier));
        require(marketFor[key] == address(0), "exists");

        (uint16 ltv, uint16 lltv, uint16 bonus) =
            tier == 0 ? (3000, 4500, 1200) : tier == 1 ? (5500, 6800, 800) : (7500, 8300, 500);
        m = address(new Market(Market.Config(collateral, loan, q, oracle, pool, tier, ltv, lltv, bonus, need)));
        marketFor[key] = m;
        markets.push(m);
        try IOracle(oracle).poke(pool) {} catch {}
        emit MarketCreated(m, collateral, loan, pool, tier);
    }
}
