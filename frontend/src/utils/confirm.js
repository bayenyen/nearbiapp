// Promise-based confirmation dialog: `if (await confirmAction({...})) { ... }`
let listener = null;

export function setConfirmListener(fn) {
  listener = fn;
}

export function confirmAction(options) {
  if (!listener) return Promise.resolve(false);
  return new Promise((resolve) => listener({ ...options, resolve }));
}
