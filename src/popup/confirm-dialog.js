// Janela de confirmação exibida antes de parar de monitorar um produto, para evitar exclusões acidentais.

const CONFIRM_VALUE = 'confirm';

/** Pergunta se o produto deve deixar de ser monitorado; resolve true só se o usuário confirmar. */
export function confirmRemoval(title) {
  const dialog = document.getElementById('remove-dialog');
  document.getElementById('remove-dialog-product').textContent = title;

  // Esc e o clique fora fecham sem valor; zerar antes evita reaproveitar a resposta anterior.
  dialog.returnValue = '';
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === CONFIRM_VALUE), { once: true });
  });
}
