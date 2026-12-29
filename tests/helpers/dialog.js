// O jsdom não implementa <dialog>: esta versão mínima reproduz o que o popup usa
// (showModal, close, returnValue e o fechamento por <form method="dialog">).

export function installDialogSupport(window) {
  const { HTMLDialogElement, document } = window;
  if (HTMLDialogElement.prototype.showModal) return;

  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };

  HTMLDialogElement.prototype.close = function close(returnValue) {
    if (!this.open) return;
    if (returnValue !== undefined) this.returnValue = returnValue;
    this.open = false;
    queueMicrotask(() => this.dispatchEvent(new window.Event('close')));
  };

  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target;
      if (form.method !== 'dialog') return;
      event.preventDefault();
      form.closest('dialog')?.close(event.submitter?.value ?? '');
    },
    true,
  );
}
