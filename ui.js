export function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export const paragraph = (text, className = '') => element('p', {class: className}, text);

export function externalLink(title, url) {
  return element('a', {href: url, target: '_blank', rel: 'noopener noreferrer'}, title, ' →');
}
