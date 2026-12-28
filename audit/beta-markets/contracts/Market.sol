// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IOracle} from "./Oracles.sol";

/// One isolated lending market: one collateral, one loan asset, one price pool.
/// No owner, no upgrades, no pause.
contract Market is ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    struct Config {
        address collateral; address loan; address quoteToken; address oracle; address pool;
        uint8 tier; uint16 ltv; uint16 lltv; uint16 bonus; uint256 minDepth;
    }

    uint256 internal constant BPS = 10_000;
    uint256 internal constant WAD = 1e18;
    uint256 internal constant VS = 1e6; // virtual shares (first-depositor protection)
    /// Total debt may not exceed this share of the quote token sitting in the price pool.
    uint256 public constant DEPTH_CAP = 1_000;

    IERC20 public immutable collateralToken;
    IERC20 public immutable loanToken;
    address public immutable quoteToken;
    IOracle public immutable oracle;
    address public immutable pool;
    uint8 public immutable tier;
    uint16 public immutable ltv;
    uint16 public immutable lltv;
    uint16 public immutable bonus;
    uint256 public immutable minDepth;

    uint256 public totalSupplyAssets;
    uint256 public totalSupplyShares;
    uint256 public totalBorrowAssets;
    uint256 public totalBorrowShares;
    uint256 public totalCollateral;
    uint256 public lastAccrual;
    mapping(address => uint256) public supplyShares;
    mapping(address => uint256) public borrowShares;
    mapping(address => uint256) public collateralOf;

    event Supply(address indexed user, uint256 assets, uint256 shares);
    event Withdraw(address indexed user, uint256 assets, uint256 shares);
    event SupplyCollateral(address indexed user, uint256 amount);
    event WithdrawCollateral(address indexed user, uint256 amount);
    event Borrow(address indexed user, uint256 assets, uint256 shares);
    event Repay(address indexed user, uint256 assets, uint256 shares);
    event Liquidate(address indexed borrower, address indexed liquidator, uint256 repaid, uint256 seized, uint256 badDebt);

    constructor(Config memory c) {
        collateralToken = IERC20(c.collateral); loanToken = IERC20(c.loan); quoteToken = c.quoteToken;
        oracle = IOracle(c.oracle); pool = c.pool; tier = c.tier;
        ltv = c.ltv; lltv = c.lltv; bonus = c.bonus; minDepth = c.minDepth;
        lastAccrual = block.timestamp;
    }

    // ---- interest: 2% base, 12% at 80% utilisation, 150% at 100% ----
    function borrowRate() public view returns (uint256 perYearWad) {
        if (totalSupplyAssets == 0) return 0.02e18;
        uint256 u = Math.min(totalBorrowAssets * WAD / totalSupplyAssets, WAD);
        if (u <= 0.8e18) return 0.02e18 + 0.10e18 * u / 0.8e18;
        return 0.12e18 + 1.38e18 * (u - 0.8e18) / 0.2e18;
    }

    function pendingInterest() public view returns (uint256) {
        return totalBorrowAssets.mulDiv(borrowRate() * (block.timestamp - lastAccrual), 365 days * WAD);
    }

    function accrue() public {
        uint256 i = pendingInterest();
        totalBorrowAssets += i;
        totalSupplyAssets += i;
        lastAccrual = block.timestamp;
        try oracle.poke(pool) {} catch {}
    }

    // ---- lenders ----
    function supply(uint256 assets) external nonReentrant {
        accrue();
        uint256 shares = assets.mulDiv(totalSupplyShares + VS, totalSupplyAssets + 1);
        require(shares > 0, "zero");
        supplyShares[msg.sender] += shares;
        totalSupplyShares += shares;
        totalSupplyAssets += assets;
        _pull(loanToken, assets);
        emit Supply(msg.sender, assets, shares);
    }

    /// Pass type(uint256).max to withdraw everything.
    function withdraw(uint256 shares) external nonReentrant {
        accrue();
        if (shares == type(uint256).max) shares = supplyShares[msg.sender];
        uint256 assets = shares.mulDiv(totalSupplyAssets + 1, totalSupplyShares + VS);
        supplyShares[msg.sender] -= shares;
        totalSupplyShares -= shares;
        totalSupplyAssets -= assets;
        require(totalBorrowAssets <= totalSupplyAssets, "liquidity is borrowed");
        loanToken.safeTransfer(msg.sender, assets);
        emit Withdraw(msg.sender, assets, shares);
    }

    // ---- borrowers ----
    function supplyCollateral(uint256 amount) external nonReentrant {
        accrue();
        collateralOf[msg.sender] += amount;
        totalCollateral += amount;
        _pull(collateralToken, amount);
        emit SupplyCollateral(msg.sender, amount);
    }

    function withdrawCollateral(uint256 amount) external nonReentrant {
        accrue();
        collateralOf[msg.sender] -= amount;
        totalCollateral -= amount;
        if (borrowShares[msg.sender] != 0) require(_withinLtv(msg.sender), "unhealthy");
        collateralToken.safeTransfer(msg.sender, amount);
        emit WithdrawCollateral(msg.sender, amount);
    }

    function borrow(uint256 assets) external nonReentrant {
        accrue();
        uint256 shares = assets.mulDiv(totalBorrowShares + VS, totalBorrowAssets + 1, Math.Rounding.Ceil);
        require(shares > 0, "zero");
        borrowShares[msg.sender] += shares;
        totalBorrowShares += shares;
        totalBorrowAssets += assets;
        require(totalBorrowAssets <= totalSupplyAssets, "not enough liquidity");
        require(_withinLtv(msg.sender), "unhealthy");
        _checkCap();
        loanToken.safeTransfer(msg.sender, assets);
        emit Borrow(msg.sender, assets, shares);
    }

    /// Debt may not exceed a share of the price pool. Beta markets override this with a fixed cap.
    function _checkCap() internal view virtual {
        uint256 depth = IERC20(quoteToken).balanceOf(pool);
        require(depth >= minDepth, "pool too thin");
        uint256 debtInQuote = totalBorrowAssets;
        if (address(loanToken) != quoteToken) (, debtInQuote) = oracle.quote(pool, address(loanToken), totalBorrowAssets);
        require(debtInQuote <= depth * DEPTH_CAP / BPS, "market borrow cap");
    }

    /// Pass type(uint256).max to repay the whole debt. Never needs the oracle.
    function repay(uint256 assets) external nonReentrant {
        accrue();
        uint256 owned = borrowShares[msg.sender];
        uint256 shares;
        uint256 debt = debtOf(msg.sender);
        if (assets >= debt) { assets = debt; shares = owned; }
        else shares = assets.mulDiv(totalBorrowShares + VS, totalBorrowAssets + 1);
        require(shares > 0, "zero");
        _reduceDebt(msg.sender, shares, assets);
        _pull(loanToken, assets);
        emit Repay(msg.sender, assets, shares);
    }

    function liquidate(address borrower, uint256 repayAssets) external nonReentrant {
        accrue();
        uint256 debt = debtOf(borrower);
        uint256 coll = collateralOf[borrower];
        (, uint256 value) = oracle.quote(pool, address(collateralToken), coll);
        require(debt > value * lltv / BPS, "healthy");
        uint256 repaid = Math.min(repayAssets, debt);
        uint256 seized = value == 0 ? coll : coll.mulDiv(repaid * (BPS + bonus) / BPS, value);
        if (seized >= coll) {
            seized = coll;
            repaid = Math.min(repaid, value.mulDiv(BPS, BPS + bonus, Math.Rounding.Ceil));
        }
        require(repaid > 0, "zero");
        uint256 shares = repaid == debt ? borrowShares[borrower]
            : repaid.mulDiv(totalBorrowShares + VS, totalBorrowAssets + 1);
        _reduceDebt(borrower, shares, repaid);
        collateralOf[borrower] = coll - seized;
        totalCollateral -= seized;

        uint256 bad;
        if (collateralOf[borrower] == 0 && borrowShares[borrower] != 0) {
            // nothing left to seize: lenders of this market share the loss
            bad = Math.min(debtOf(borrower), totalBorrowAssets);
            totalBorrowShares -= borrowShares[borrower];
            borrowShares[borrower] = 0;
            totalBorrowAssets -= bad;
            totalSupplyAssets -= Math.min(bad, totalSupplyAssets);
        }
        _pull(loanToken, repaid);
        collateralToken.safeTransfer(msg.sender, seized);
        emit Liquidate(borrower, msg.sender, repaid, seized, bad);
    }

    // ---- views ----
    function debtOf(address u) public view returns (uint256) {
        uint256 s = borrowShares[u];
        if (s == 0) return 0;
        return s.mulDiv(totalBorrowAssets + pendingInterest() + 1, totalBorrowShares + VS, Math.Rounding.Ceil);
    }

    function supplyOf(address u) external view returns (uint256) {
        return supplyShares[u].mulDiv(totalSupplyAssets + pendingInterest() + 1, totalSupplyShares + VS);
    }

    function _withinLtv(address u) internal view returns (bool) {
        (uint256 value,) = oracle.quote(pool, address(collateralToken), collateralOf[u]);
        return debtOf(u) <= value * ltv / BPS;
    }

    function _reduceDebt(address u, uint256 shares, uint256 assets) internal {
        borrowShares[u] -= shares;
        totalBorrowShares -= shares;
        totalBorrowAssets -= Math.min(assets, totalBorrowAssets);
    }

    /// Fee-on-transfer and rebasing-on-transfer tokens are rejected.
    function _pull(IERC20 t, uint256 amount) internal {
        uint256 before = t.balanceOf(address(this));
        t.safeTransferFrom(msg.sender, address(this), amount);
        require(t.balanceOf(address(this)) - before == amount, "fee-on-transfer token");
    }
}
