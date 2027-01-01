function pageMenuScan(target, limit, attribute) {
  const start = target;
  const page = globalThis;
  const doc = page.document;
  const TRIGGER = "a[href],a[onclick],button,summary,[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=button],[role=link],[role=tab],[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded]";
  const HEADING = "h1,h2,h3,h4,h5,h6,[role=heading]";
  const REGION = "nav,aside,section,form,dialog,[role=navigation],[role=region],[role=menu],[role=menubar],[role=dialog],[role=complementary],[role=tablist],[role=group]";
  const ITEM = "a[href],a[onclick],button,[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=link],[role=button]";
  const SAFE_CLICK = "button,summary,[aria-expanded],[aria-haspopup]:not([aria-haspopup=false])";
  const clip = (value) => value.length <= 80 ? value : `${value.slice(0, 79).trimEnd()}…`;
  const textOf = (node) => (node.textContent ?? "").replace(/\s+/g, " ").trim();
  const nameOf = (node, own) => {
    const label = node.getAttribute("aria-label")?.trim();
    if (label)
      return clip(label);
    const labelledBy = node.getAttribute("aria-labelledby");
    if (labelledBy) {
      const parts = [];
      for (const id of labelledBy.split(/\s+/)) {
        const labeller = id ? doc.getElementById(id) : null;
        const text = labeller ? textOf(labeller) : "";
        if (text)
          parts.push(text);
      }
      if (parts.length > 0)
        return clip(parts.join(" "));
    }
    if (!own)
      return "";
    return clip(textOf(node) || (node.getAttribute("title") ?? "").trim());
  };
  const shown = (node) => node.checkVisibility?.({ visibilityProperty: true, checkVisibilityCSS: true }) ?? true;
  const hidden = (node) => !shown(node) || node.closest('[aria-hidden="true"]') !== null;
  const opensMenu = (node) => node.matches(SAFE_CLICK) || !node.matches("a[href]") || /^\s*(?:#|javascript:|$)/i.test(node.getAttribute("href") ?? "");
  const openerOf = (branch, holder, element) => {
    if (branch.matches(TRIGGER))
      return;
    const level = (node, opener) => {
      const text = nameOf(node, true);
      return text ? { node, text, opener } : undefined;
    };
    if (branch.id) {
      const control = doc.querySelector(`[aria-controls~="${page.CSS.escape(branch.id)}"]`);
      if (control && !control.contains(element))
        return level(control, true);
    }
    if (branch.matches("li,[role=listitem]"))
      return;
    const inItem = holder.matches("li,[role=menuitem],[role=none],[role=presentation]");
    let sibling = branch.previousElementSibling;
    for (let step = 0;sibling && step < 3; step++, sibling = sibling.previousElementSibling) {
      if (sibling.matches(HEADING))
        return level(sibling, false);
      if (sibling.matches(TRIGGER))
        return level(sibling, true);
      if (inItem) {
        const triggers = sibling.querySelectorAll(TRIGGER).length;
        const trigger = triggers === 1 ? sibling.querySelector(TRIGGER) : null;
        if (trigger)
          return level(trigger, true);
        if (triggers === 0) {
          const heading = sibling.querySelector(HEADING);
          if (heading)
            return level(heading, false);
          if (textOf(sibling))
            return level(sibling, true);
        }
      }
      if (textOf(sibling))
        return;
    }
    return;
  };
  const ancestry = (element) => {
    const levels = [];
    let branch = element;
    for (let holder = element.parentElement;holder && holder !== doc.body; holder = holder.parentElement) {
      const opener = branch === element ? undefined : openerOf(branch, holder, element);
      if (opener && levels.at(-1)?.text !== opener.text)
        levels.push(opener);
      if (holder.matches(REGION)) {
        const text = nameOf(holder, false);
        if (text && levels.at(-1)?.text !== text)
          levels.push({ node: holder, text, opener: false });
      }
      branch = holder;
    }
    return levels.reverse();
  };
  if (start)
    return { path: ancestry(start).map((level) => level.text), items: [] };
  for (const tagged of doc.querySelectorAll(`[${attribute}]`))
    tagged.removeAttribute(attribute);
  const items = [];
  const openerTags = new Map;
  for (const node of doc.body?.querySelectorAll(ITEM) ?? []) {
    if (items.length >= limit)
      break;
    if (!hidden(node))
      continue;
    const label = nameOf(node, true);
    if (!label)
      continue;
    const levels = ancestry(node);
    const openers = levels.filter((level) => level.opener);
    if (openers.length === 0 || hidden(openers[0].node))
      continue;
    const tag = `h${items.length + 1}`;
    node.setAttribute(attribute, tag);
    const reveal = openers.map((level) => {
      let openerTag = openerTags.get(level.node);
      if (!openerTag) {
        openerTag = `t${openerTags.size + 1}`;
        openerTags.set(level.node, openerTag);
        level.node.setAttribute(attribute, openerTag);
      }
      return { tag: openerTag, label: level.text, click: opensMenu(level.node) };
    });
    const role = node.getAttribute("role") ?? (node.tagName === "A" ? "link" : node.tagName === "BUTTON" ? "button" : "generic");
    const href = node.getAttribute("href");
    items.push({
      tag,
      role,
      label,
      ...href === null ? {} : { url: href },
      path: levels.map((level) => level.text),
      reveal
    });
  }
  return { path: [], items };
}
