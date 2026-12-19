// Ponto de entrada do segundo plano: apenas liga os eventos do navegador aos módulos.

import { ALARM_PERIOD_MINUTES, MessageType } from '../shared/constants.js';
import { onStorageChange } from '../shared/storage.js';
import { refreshDropBadge } from './badge.js';
import { checkPrices } from './price-checker.js';
import { openProductFromNotification } from './notifier.js';

const CHECK_ALARM = 'check-prices';

async function scheduleChecks() {
  const alarm = await chrome.alarms.get(CHECK_ALARM);
  if (alarm?.periodInMinutes === ALARM_PERIOD_MINUTES) return;

  chrome.alarms.create(CHECK_ALARM, { delayInMinutes: 1, periodInMinutes: ALARM_PERIOD_MINUTES });
}

chrome.runtime.onInstalled.addListener(scheduleChecks);
chrome.runtime.onStartup.addListener(scheduleChecks);

// O contador do ícone não sobrevive ao reinício do navegador, então é refeito ao iniciar
// e a cada mudança nos produtos (preço atualizado, produto cadastrado ou removido).
chrome.runtime.onInstalled.addListener(refreshDropBadge);
chrome.runtime.onStartup.addListener(refreshDropBadge);
onStorageChange(refreshDropBadge);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_ALARM) checkPrices({ onlyDue: true });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== MessageType.CHECK_NOW) return false;

  checkPrices().then(() => sendResponse({ ok: true }));
  return true; // mantém o canal aberto para a resposta assíncrona
});

chrome.notifications.onClicked.addListener(openProductFromNotification);
