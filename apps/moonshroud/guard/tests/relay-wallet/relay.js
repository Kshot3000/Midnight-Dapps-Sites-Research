// The extension side of two pretend wallets, listening the way 1AM 6.4 and
// Lace 2.5 do. Everything that gets this far is what a real wallet would act on.
const reached = [];
addEventListener("message", (event) => {
  const { data } = event;
  if (event.source !== window || !data) return;
  const oneam = data.source === "1am-injected";
  if (!oneam && typeof data.request?.method !== "string") return;
  reached.push(oneam ? { type: data.type, payload: data.payload } : { type: data.request.method, args: data.request.args });
  document.documentElement.dataset.reached = JSON.stringify(reached);
  setTimeout(() => postMessage(oneam ? { source: "1am-content", id: data.id } : { baseChannelName: "relay", messageId: data.messageId, response: true }), 150);
});
