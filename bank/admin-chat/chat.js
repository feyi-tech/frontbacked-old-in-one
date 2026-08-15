// Get query parameters
const urlParams = new URLSearchParams(window.location.search);
const c = urlParams.get('c');
const k = urlParams.get('k');
const lang = urlParams.get('lang');
console.log("lang::::", lang)

const root = "https://chat.linkclone.com"
// Build iframe URL if both c and k are present
if (c && k) {
  const iframe = document.createElement('iframe');
  iframe.src = `${root}/?c=${encodeURIComponent(c)}&k=${encodeURIComponent(k)}${lang? `&lang=${encodeURIComponent(lang)}` : ""}`;
  iframe.style.position = 'fixed';
  iframe.style.top = '0';
  iframe.style.left = '0';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.zIndex = '9999';
  document.body.appendChild(iframe);
} else {
  document.body.innerText = 'Missing "c" or "k" query parameter in URL.';
}