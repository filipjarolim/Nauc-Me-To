export function closestFromPoint(x: number, y: number, selector: string) {
  return (
    document
      .elementsFromPoint(x, y)
      .map((node) => node.closest(selector))
      .find((node): node is Element => Boolean(node)) ?? null
  );
}

export function markDropTarget(
  node: Element | null,
  attr: string,
  value = "",
) {
  document.querySelectorAll(`[${attr}]`).forEach((item) => {
    item.removeAttribute(attr);
  });
  node?.setAttribute(attr, value);
}

export function clearDropTargets(attr: string) {
  document.querySelectorAll(`[${attr}]`).forEach((item) => {
    item.removeAttribute(attr);
  });
}

export function insertBeforeId<T>(
  items: T[],
  getId: (item: T) => string,
  fromId: string,
  beforeId: string,
) {
  if (fromId === beforeId) {
    return items;
  }
  const moving = items.find((item) => getId(item) === fromId);
  if (!moving) {
    return items;
  }
  const next = items.filter((item) => getId(item) !== fromId);
  const index = next.findIndex((item) => getId(item) === beforeId);
  if (index === -1) {
    next.push(moving);
    return next;
  }
  next.splice(index, 0, moving);
  return next;
}

export function sameIds<T>(left: T[], right: T[], getId: (item: T) => string) {
  return (
    left.length === right.length &&
    left.every((item, index) => getId(item) === getId(right[index]))
  );
}

export function placeByClientY<T>(
  items: T[],
  getId: (item: T) => string,
  draggingId: string,
  clientY: number,
  selector: (id: string) => string,
) {
  const dragging = items.find((item) => getId(item) === draggingId);
  if (!dragging) {
    return items;
  }

  const others = items.filter((item) => getId(item) !== draggingId);
  let insertAt = others.length;
  for (let index = 0; index < others.length; index += 1) {
    const node = document.querySelector(selector(getId(others[index])));
    if (!(node instanceof HTMLElement)) {
      continue;
    }
    const rect = node.getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      insertAt = index;
      break;
    }
  }

  const next = [...others];
  next.splice(insertAt, 0, dragging);
  return next;
}

export function mergeVisibleOrder<T>(
  all: T[],
  visible: T[],
  getId: (item: T) => string,
) {
  const nextVisible = [...visible];
  const visibleIds = new Set(visible.map(getId));
  let index = 0;
  return all.map((item) =>
    visibleIds.has(getId(item)) ? nextVisible[index++] : item,
  );
}
