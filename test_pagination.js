const fetch = require('node-fetch'); // assuming available or simulated
const pageLimit = 100;
let skip = 0;
while (true) {
    console.log("Fetching skip:", skip);
    // Simulation: GHL returns 50 items even if we ask for 100
    const page = new Array(50).fill({}); 
    console.log("Got page length:", page.length);
    if (page.length < pageLimit) {
        console.log("BREAK triggered: 50 < 100");
        break;
    }
    skip += pageLimit;
}
