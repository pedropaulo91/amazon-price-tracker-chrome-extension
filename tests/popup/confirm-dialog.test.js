// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { confirmRemoval } from '../../src/popup/confirm-dialog.js';

const POPUP_HTML = readFileSync('src/popup/popup.html', 'utf8');

const dialog = () => document.getElementById('remove-dialog');
const button = (value) => dialog().querySelector(`button[value="${value}"]`);

describe('confirmRemoval', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = POPUP_HTML;
  });

  it('abre a janela com o nome do produto', () => {
    confirmRemoval('Fone de Ouvido');
    expect(dialog().open).toBe(true);
    expect(document.getElementById('remove-dialog-product').textContent).toBe('Fone de Ouvido');
  });

  it('confirma ao clicar em "Parar de monitorar"', async () => {
    const answer = confirmRemoval('Fone');
    button('confirm').click();
    await expect(answer).resolves.toBe(true);
    expect(dialog().open).toBe(false);
  });

  it('cancela ao clicar em "Cancelar"', async () => {
    const answer = confirmRemoval('Fone');
    button('cancel').click();
    await expect(answer).resolves.toBe(false);
  });

  it('cancela ao fechar sem escolher (Esc ou clique fora), mesmo depois de uma confirmação', async () => {
    const first = confirmRemoval('Fone');
    button('confirm').click();
    await first;

    const second = confirmRemoval('Teclado');
    dialog().close();
    await expect(second).resolves.toBe(false);
  });
});
