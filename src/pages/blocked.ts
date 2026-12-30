const params = new URLSearchParams(window.location.search);
const reason = params.get('reason');
const goal = params.get('goal');

const reasonEl = document.getElementById('reason-text');
const goalEl = document.getElementById('goal-pill');

if (reason && reasonEl) reasonEl.textContent = reason;
if (goal && goalEl) goalEl.textContent = `Goal: ${goal}`;
