// The ARIA tabs pattern, for one row of tabs.

function tabsIn(tabList) {
  return [...tabList.querySelectorAll('[role="tab"]')];
}

/**
 * Marks `id`'s tab as the selected one. Every row keeps exactly one tab in the
 * tab order, so with the selection in the other row this one stays reachable
 * through the tab that last held it.
 */
export function selectTab(tabList, id) {
  const tabs = tabsIn(tabList);
  const selected = tabs.find((tab) => tab.dataset.section === id);
  const stop = selected || tabs.find((tab) => tab.tabIndex === 0) || tabs[0];

  tabs.forEach((tab) => {
    tab.classList.toggle('active', tab === selected);
    tab.setAttribute('aria-selected', String(tab === selected));
    tab.tabIndex = tab === stop ? 0 : -1;
  });
  // The row scrolls sideways once there are more tabs than fit.
  selected?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/**
 * Arrow keys move focus between tabs and select the one they land on; Home and
 * End jump to the first and last. Delegated, so it covers tabs added later.
 */
export function enableArrowKeys(tabList) {
  tabList.addEventListener('keydown', (e) => {
    const tabs = tabsIn(tabList);
    const current = tabs.indexOf(document.activeElement);
    if (current === -1) {
      return;
    }

    const target = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (target === undefined) {
      return;
    }

    e.preventDefault();
    tabs[target].focus();
    tabs[target].click();
  });
}
