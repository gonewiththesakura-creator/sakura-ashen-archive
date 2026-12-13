// Unified mouse, click/drag, and keyboard input controller.

export function bindInputController(rootEl, controller) {
  let dragCardUid = null;
  let dragStartY = 0;

  rootEl.addEventListener('pointerover', (ev) => {
    const cardBtn = ev.target.closest('.hand-fan .game-card');
    if (cardBtn) {
      controller.setHoveredCard(cardBtn.dataset.cardUid);
    }
  });

  rootEl.addEventListener('pointerout', (ev) => {
    const cardBtn = ev.target.closest('.hand-fan .game-card');
    if (cardBtn && !cardBtn.contains(ev.relatedTarget)) {
      controller.setHoveredCard(null);
    }
  });

  rootEl.addEventListener('pointerdown', (ev) => {
    const cardBtn = ev.target.closest('.hand-fan .game-card');
    if (cardBtn) {
      dragCardUid = cardBtn.dataset.cardUid;
      dragStartY = ev.clientY;
    }
  });

  rootEl.addEventListener('pointerup', (ev) => {
    if (dragCardUid) {
      const movedUp = dragStartY - ev.clientY > 55;
      const enemySlot = ev.target.closest('.enemy-slot');
      if (movedUp || enemySlot) {
        const targetUid = enemySlot ? enemySlot.dataset.enemyUid : null;
        controller.playHandCard(dragCardUid, targetUid);
        dragCardUid = null;
        return;
      }
      dragCardUid = null;
    }
  });

  rootEl.addEventListener('click', (ev) => {
    const stopEl = ev.target.closest('[data-stop-prop="true"]');
    const actionEl = ev.target.closest('[data-action]');

    if (actionEl) {
      const action = actionEl.dataset.action;
      if (action === 'close-modal') {
        controller.closeModal();
        return;
      }
      controller.handleAction(action);
      return;
    }

    if (ev.target.closest('.modal-backdrop') && !stopEl) {
      controller.closeModal();
      return;
    }

    // Shop card purchase
    const shopCardEl = ev.target.closest('[data-shop-card]');
    if (shopCardEl) {
      controller.buyShopCard(shopCardEl.dataset.shopCard);
      return;
    }

    // Shop relic purchase
    const shopRelicEl = ev.target.closest('[data-shop-relic]');
    if (shopRelicEl) {
      controller.buyShopRelic(shopRelicEl.dataset.shopRelic);
      return;
    }

    // Card click in hand, draft, or forge upgrade
    const cardEl = ev.target.closest('.game-card');
    if (cardEl && cardEl.dataset.cardUid) {
      controller.clickCard(cardEl.dataset.cardUid, cardEl);
      return;
    }

    // Enemy target click
    const enemyEl = ev.target.closest('.enemy-slot');
    if (enemyEl && enemyEl.dataset.enemyUid) {
      controller.selectEnemy(enemyEl.dataset.enemyUid);
      return;
    }

    // Map node click
    const nodeEl = ev.target.closest('[data-node-id]');
    if (nodeEl && !nodeEl.disabled) {
      controller.enterMapNode(nodeEl.dataset.nodeId);
    }
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const key = ev.key.toLowerCase();

    if (key === 'escape') {
      controller.closeModal();
      return;
    }
    if (key === 'd') {
      controller.handleAction('toggle-deck');
      return;
    }
    if (key === 'm') {
      controller.handleAction('toggle-map');
      return;
    }
    if (key === 'e') {
      controller.handleAction('end-turn');
      return;
    }
    if (key === 'tab' || key === 'arrowleft' || key === 'arrowright') {
      if (controller.isInCombat()) {
        ev.preventDefault();
        controller.cycleTarget(key === 'arrowleft' ? -1 : 1);
      }
      return;
    }
    if (/^[1-8]$/.test(key)) {
      const idx = Number(key) - 1;
      controller.playHandIndex(idx);
    }
  });
}
