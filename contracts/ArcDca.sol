// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
// Recurring DCA: user deposits USDC, schedule periodic buys of internal "ARC" at owner-set rate.
contract ArcDca {
    address public owner;
    uint256 public rate = 1e18; // ARC per USDC (1e18)
    struct Plan { address user; uint256 amountPer; uint256 interval; uint256 deposited; uint256 spent; uint256 lastBuy; uint256 acquired; bool active; uint256 createdAt; }
    Plan[] public plans;
    mapping(address => uint256[]) public myPlans;
    event PlanCreated(uint256 indexed id, address user, uint256 amountPer, uint256 interval);
    event Bought(uint256 indexed id, uint256 spent, uint256 acquired);
    constructor() { owner = msg.sender; }
    function setRate(uint256 r) external { require(msg.sender==owner,"no"); rate=r; }
    function create(uint256 amountPer, uint256 intervalHours) external payable {
        require(amountPer > 0 && msg.value >= amountPer && intervalHours > 0, "Invalid");
        plans.push(Plan(msg.sender, amountPer, intervalHours*1 hours, msg.value, 0, 0, 0, true, block.timestamp));
        myPlans[msg.sender].push(plans.length-1);
        emit PlanCreated(plans.length-1, msg.sender, amountPer, intervalHours*1 hours);
    }
    function executeBuy(uint256 id) external {
        Plan storage p = plans[id];
        require(p.active && block.timestamp >= p.lastBuy + p.interval, "Not due");
        require(p.deposited - p.spent >= p.amountPer, "Funds exhausted");
        p.lastBuy = block.timestamp; p.spent += p.amountPer;
        uint256 got = p.amountPer * rate / 1e18;
        p.acquired += got;
        emit Bought(id, p.amountPer, got);
    }
    function topUp(uint256 id) external payable { require(plans[id].user==msg.sender,"no"); plans[id].deposited += msg.value; }
    function withdraw(uint256 id) external {
        Plan storage p = plans[id];
        require(p.user==msg.sender && p.active, "no"); p.active=false;
        uint256 remain = p.deposited - p.spent; 
        if(remain>0){ (bool ok,)=payable(p.user).call{value:remain}(""); require(ok,"f"); }
    }
    function dueNow(uint256 id) external view returns (bool) { Plan memory p=plans[id]; return p.active && block.timestamp >= p.lastBuy + p.interval && (p.deposited - p.spent) >= p.amountPer; }
    function getPlan(uint256 id) external view returns (Plan memory) { return plans[id]; }
    function getMyPlans(address u) external view returns (uint256[] memory) { return myPlans[u]; }
    function totalPlans() external view returns (uint256) { return plans.length; }
}