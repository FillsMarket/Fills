const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=a=>a.slice(0,6)+'…'+a.slice(-4);
const usd=n=>!isFinite(n)?'—':n>=1e6?'$'+(n/1e6).toFixed(2)+'M':n>=1?'$'+n.toLocaleString('en-US',{maximumFractionDigits:2}):'$'+Number(n.toPrecision(3));
document.querySelectorAll('[data-header]').forEach(h=>h.outerHTML=`<header><div class="w">
<a class="brand" href="/"><img src="logo.svg" alt="">FILLS</a>
<nav><a href="/markets">Markets</a><a href="/points">Points</a><a href="/#check">Check a coin</a><a href="/#how">How it works</a><a href="/#safety">Safety</a><a href="/#faq">FAQ</a></nav>
<div class="btns"><a class="btn mob" href="/markets">Markets</a><a class="btn mob" href="/points">Points</a><a class="btn hide" href="/docs">Docs</a><a class="btn dark" href="/markets">Launch app <b>→</b></a></div></div></header>`);
