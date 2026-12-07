"use strict";
/* Markdown + LaTeX -> HTML cho câu hỏi lấy từ ngân hàng đề.
   Công thức được tách ra trước khi chạy marked (để _, *, \ trong LaTeX không bị
   hiểu nhầm là Markdown), dựng bằng KaTeX, rồi ghép trả lại. */

function texToHTML(tex, display) {
  if (typeof katex === "undefined") return (display ? "$$" : "$") + tex + (display ? "$$" : "$");
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore", output: "html" });
  } catch (e) { return tex; }
}
function protectMath(src) {
  const store = [];
  const keep = html => { store.push(html); return "" + (store.length - 1) + ""; };
  let s = (src || "").replace(/\\\$/g, () => keep("$"));
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => keep(texToHTML(t, true)));
  s = s.replace(/\$([^$\n]+?)\$/g, (m, t) => keep(texToHTML(t, false)));
  return { s, store };
}
function restore(html, store) {
  return html.replace(/(\d+)/g, (m, i) => store[+i]);
}
function md(src) {
  const { s, store } = protectMath(src);
  const html = (typeof marked !== "undefined") ? marked.parse(s, { breaks: true, gfm: true }) : s.replace(/\n/g, "<br>");
  return restore(html, store);
}
function mdInline(src) {
  const { s, store } = protectMath(src);
  const html = (typeof marked !== "undefined") ? marked.parseInline(s, { breaks: true, gfm: true }) : s.replace(/\n/g, "<br>");
  return restore(html, store);
}
