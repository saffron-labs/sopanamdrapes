import { Fragment } from 'react';

/**
 * The owner's headlines: a new line breaks the line and *stars* make words italic (the site's gold italic).
 * Plain text only: nothing the owner types is ever treated as HTML.
 */
export function Headline({ text }) {
  const lines = String(text || '').split('\n');
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/(\*[^*]+\*)/).map((part, j) => (/^\*[^*]+\*$/.test(part) ? <em key={j}>{part.slice(1, -1)}</em> : part))}
    </Fragment>
  ));
}

/**
 * Policy page text: "## " headings, "- " bullets, "1. " steps, blank lines between paragraphs.
 * Again plain text only.
 */
export function PolicyText({ text }) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((block, i) => {
    const lines = block.split('\n').map((l) => l.trim());
    if (lines.length === 1 && lines[0].startsWith('## ')) return <h2 key={i}>{lines[0].slice(3)}</h2>;
    const out = [];
    let list = null;
    const flush = () => {
      if (list) out.push(list.ordered ? <ol key={out.length}>{list.items}</ol> : <ul key={out.length}>{list.items}</ul>);
      list = null;
    };
    let para = [];
    const flushPara = () => {
      if (para.length) out.push(<p key={out.length}>{para.join(' ')}</p>);
      para = [];
    };
    for (const line of lines) {
      const bullet = /^[-•*]\s+(.*)$/.exec(line);
      const step = /^\d+[.)]\s+(.*)$/.exec(line);
      if (line.startsWith('## ')) {
        flushPara();
        flush();
        out.push(<h2 key={out.length}>{line.slice(3)}</h2>);
      } else if (bullet || step) {
        flushPara();
        const ordered = !!step;
        if (list && list.ordered !== ordered) flush();
        if (!list) list = { ordered, items: [] };
        list.items.push(<li key={list.items.length}>{(bullet || step)[1]}</li>);
      } else {
        flush();
        para.push(line);
      }
    }
    flushPara();
    flush();
    return <Fragment key={i}>{out}</Fragment>;
  });
}
