import { projects, runExample } from "./project-data.mjs?v=2";

const get = (id) => document.getElementById(id);
const project = projects.find(({ slug }) => slug === document.body.dataset.project);
const scenarios = get("scenario-form");

if (project?.examples && scenarios) {
  const select = get("scenario");
  const outcome = get("outcome");
  function showInputs() {
    get("fixture").textContent = JSON.stringify(project.examples[select.selectedIndex].input, null, 2);
    outcome.textContent = "";
    delete outcome.dataset.accepted;
  }
  select.addEventListener("change", showInputs);
  scenarios.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = runExample(project, select.selectedIndex);
    outcome.dataset.accepted = String(result.accepted);
    outcome.textContent = result.message;
  });
  showInputs();
  scenarios.hidden = false;
}

const bidForm = get("bid-form");
if (project?.slug === "silent-gavel" && bidForm) {
  const seedAuction = project.examples[0].input;
  const amountField = get("bid");
  const review = get("bid-review");
  const receipt = get("bid-receipt");
  const close = get("close-auction");
  const reset = get("reset-auction");
  const auctionOutcome = get("auction-outcome");
  let auction;
  let pendingBid;
  let recordedBid;

  function display() {
    get("phase").textContent = auction.closed ? "Bidding closed" : "Bidding open";
    get("bid-count").textContent = auction.bids.length;
    bidForm.hidden = auction.closed || recordedBid || pendingBid !== null;
    review.hidden = auction.closed || pendingBid === null;
    receipt.hidden = !recordedBid;
    close.hidden = auction.closed;
    reset.hidden = !auction.closed;
  }

  function start() {
    auction = { ...seedAuction, closed: false, bids: [...seedAuction.bids] };
    pendingBid = null;
    recordedBid = false;
    bidForm.reset();
    get("review-amount").textContent = "";
    auctionOutcome.textContent = "";
    delete auctionOutcome.dataset.accepted;
    display();
  }

  bidForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (auction.closed || recordedBid || !bidForm.reportValidity()) return;
    pendingBid = amountField.valueAsNumber;
    get("review-amount").textContent = new Intl.NumberFormat().format(pendingBid);
    display();
    get("review-title").focus();
  });

  get("edit-bid").addEventListener("click", () => {
    pendingBid = null;
    display();
    amountField.focus();
  });

  get("confirm-bid").addEventListener("click", () => {
    if (auction.closed || recordedBid || pendingBid === null) return;
    auction.bids.push({ ref: "SG-03", amount: pendingBid });
    pendingBid = null;
    recordedBid = true;
    bidForm.reset();
    get("review-amount").textContent = "";
    display();
    get("receipt-title").focus();
  });

  close.addEventListener("click", () => {
    if (auction.closed) return;
    pendingBid = null;
    bidForm.reset();
    get("review-amount").textContent = "";
    auction.closed = true;
    const result = project.evaluate(auction);
    auctionOutcome.dataset.accepted = String(result.accepted);
    auctionOutcome.textContent = result.message;
    display();
    reset.focus();
  });

  reset.addEventListener("click", () => {
    start();
    amountField.focus();
  });

  start();
  get("demo-controls").hidden = false;
}
