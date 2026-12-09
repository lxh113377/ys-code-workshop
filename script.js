// YS · 代码工坊 —— 交互脚本（原生 JS，无依赖）
(function () {
  "use strict";

  /* ---------- 项目数据 ---------- */
  var PROJECTS = [
    { tag: "web",  name: "校园二手书交易站", meta: "2026.03 · 前端练手", desc: "一个面向校内教材与闲置教材流转的小站。做了搜索、分类筛选与收藏，后端用 Spring Boot + MySQL，接口自己设计自己联调。",
      tags: ["HTML/CSS", "Spring Boot", "MySQL"], links: [["源码", "#"], ["笔记", "#"]] },
    { tag: "mini", name: "记账微信小程序", meta: "2026.05 · 小程序", desc: "每天记一笔，月底自动出一张分类饼图。踩过的坑：分包加载首屏白屏、小程序 setData 频繁导致掉帧，最后用分页 + 节流解决。",
      tags: ["微信小程序", "云开发", "Canvas"], links: [["源码", "#"], ["截图", "#"]] },
    { tag: "api",  name: "统一登录与鉴权服务", meta: "2026.04 · 后端", desc: "给几个练手项目共用的登录服务：JWT 签发、刷新、拦截器、角色权限。踩过的坑：Token 过期后并发请求重复刷新，后来加了刷新锁。",
      tags: ["Java", "JWT", "Redis"], links: [["接口文档", "#"], ["源码", "#"]] },
    { tag: "web",  name: "个人博客与笔记站", meta: "2026.02 · 前端", desc: "写代码笔记的地方。Markdown 渲染 + 代码高亮 + 目录锚点，部署在 GitHub Pages，改完刷新就生效。",
      tags: ["Vue 3", "Vite", "Markdown"], links: [["在线", "#"], ["源码", "#"]] },
    { tag: "mini", name: "校园失物招领小程序", meta: "2026.06 · 小程序", desc: "捡到东西发个帖，找到了就认领。用云开发做图片上传与模糊搜索，最有用的功能其实是「按物品颜色筛选」。",
      tags: ["微信小程序", "云存储", "搜索"], links: [["源码", "#"], ["笔记", "#"]] },
    { tag: "api",  name: "文件上传与预览接口", meta: "2026.01 · 后端", desc: "一个通用上传服务，支持分片、断点续传与在线预览。前端用流式读取配合 Range 请求做视频拖动。",
      tags: ["Spring Boot", "分片上传", "Range"], links: [["源码", "#"], ["文档", "#"]] }
  ];

  /* ---------- 代码片段 ---------- */
  var SNIPPETS = [
    { name: "request.js", lang: "javascript", code:
"// 统一的请求封装：自动带 token、401 自动跳登录、超时可控
export function request(url, options = {}) {
  const token = localStorage.getItem('token') || ''
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeout || 10000)

  return fetch(url, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: options.data ? JSON.stringify(options.data) : undefined,
    signal: controller.signal
  })
    .then(async (res) => {
      clearTimeout(timer)
      if (res.status === 401) {
        localStorage.removeItem('token')
        location.href = '/login'
        throw new Error('未登录')
      }
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || '请求失败')
      return data
    })
    .catch((err) => {
      clearTimeout(timer)
      if (err.name === 'AbortError') throw new Error('请求超时')
      throw err
    })
}" },
    { name: "auth.interceptor.js", lang: "javascript", code:
"// Spring Boot：登录拦截器，未带 token 直接 401
@Configuration
public class AuthInterceptor implements WebMvcConfigurer {

  @Autowired private JwtUtil jwtUtil;

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry.addInterceptor(new HandlerInterceptor() {
      @Override
      public boolean preHandle(HttpServletRequest req,
                              HttpServletResponse resp,
                              Object handler) {
        if ("OPTIONS".equals(req.getMethod())) return true;

        String header = req.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
          resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
          return false;
        }
        try {
          Claims claims = jwtUtil.parse(header.substring(7));
          req.setAttribute("userId", claims.getSubject());
          return true;
        } catch (Exception e) {
          resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
          return false;
        }
      }
    }).addPathPatterns("/api/**")
     .excludePathPatterns("/api/auth/login", "/api/auth/register");
  }
}" },
    { name: "db_index.sql", lang: "sql", code:
"-- 图书表：给「标题 + 作者」加联合索引，列表页快很多
CREATE TABLE book (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  title       VARCHAR(120) NOT NULL,
  author      VARCHAR(60)  NOT NULL DEFAULT '',
  price       DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  stock       INT          NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_title_author (title, author)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 查询某本书及其库存（覆盖索引，避免回表）
SELECT title, author, price, stock
FROM book
WHERE title = ? AND author = ?;" },
    { name: "list.wxml", lang: "html", code:
"<!-- 小程序列表页：下拉刷新 + 上拉加载更多 -->
<view class="list">
  <view class="item" wx:for="{{list}}" wx:key="id">
    <image class="cover" src="{{item.cover}}" mode="aspectFill" lazy-load />
    <view class="info">
      <text class="title">{{item.title}}</text>
      <text class="price">￥{{item.price}}</text>
    </view>
  </view>

  <view class="state" wx:if="{{!list.length && !loading}}">
    还没有数据，先去记一笔吧
  </view>
  <view class="state" wx:if="{{loading}}">加载中…</view>
</view>" },
    { name: "sql_paging.sql", lang: "sql", code:
"-- 分页查询：先排序再 limit，数据量大时比 offset 快
SELECT id, title, price
FROM book
WHERE stock > 0
ORDER BY created_at DESC, id DESC
LIMIT 20 OFFSET 0;

-- 统计总条数单独走一次，别跟主查询混在一起
SELECT COUNT(*) AS total
FROM book
WHERE stock > 0;" }
  ];

  /* ---------- 渲染项目卡 ---------- */
  var cardsBox = document.getElementById("cards");
  var emptyTip = document.getElementById("emptyTip");

  function renderCards(tag) {
    if (!cardsBox) return;
    var list = tag === "all" ? PROJECTS : PROJECTS.filter(function (p) { return p.tag === tag; });
    cardsBox.innerHTML = "";
    list.forEach(function (p, i) {
      var el = document.createElement("article");
      el.className = "card";
      el.style.animationDelay = (i * 60) + "ms";
      el.innerHTML =
        '<div class="meta">' + p.meta + '</div>' +
        '<h3></h3><p></p>' +
        '<div class="tags">' + p.tags.map(function (t) { return '<span>' + t + '</span>'; }).join("") + '</div>' +
        '<div class="links">' + p.links.map(function (l, k) {
          return '<a href="' + l[1] + '">' + l[0] + '</a>';
        }).join("") + '</div>';
      el.querySelector("h3").textContent = p.name;
      el.querySelector("p").textContent = p.desc;
      cardsBox.appendChild(el);
    });
    if (emptyTip) emptyTip.hidden = list.length !== 0;
  }

  var filters = document.getElementById("filters");
  if (filters) {
    filters.addEventListener("click", function (e) {
      var btn = e.target.closest(".chip");
      if (!btn) return;
      Array.prototype.forEach.call(filters.querySelectorAll(".chip"), function (c) {
        c.classList.toggle("active", c === btn);
      });
      renderCards(btn.dataset.tag);
    });
  }
  renderCards("all");

  /* ---------- 代码片段 ---------- */
  var tabs = document.getElementById("snipTabs");
  var codeBox = document.getElementById("snipCode");
  var nameBox = document.getElementById("snipName");
  var copyBtn = document.getElementById("copyBtn");

  var HL = {
    javascript: [
      [/(^\s*\/\/.*$)/gm, "c"],
      [/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, "s"],
      [/\b(const|let|var|function|return|if|else|for|while|new|class|extends|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|null|undefined|true|false|this|super|static|void|delete|switch|case|break|continue)\b/g, "k"],
      [/\b([A-Z][A-Za-z0-9_]{2,})\b/g, "f"]
    ],
    sql: [
      [/(--.*$)/gm, "c"],
      [/('(?:[^']|'')*')/g, "s"],
      [/\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|GROUP|BY|ORDER|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|PRIMARY|KEY|INDEX|UNIQUE|DEFAULT|NOT|NULL|AND|OR|AS|CASE|WHEN|THEN|END)\b/gi, "k"]
    ],
    html: [
      [/(&lt;!--[\s\S]*?--&gt;)/g, "c"],
      [/("[^"]*"|'[^']*')/g, "s"],
      [/(&lt;\/?[a-zA-Z][\w-]*)/g, "k"]
    ]
  };

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlight(code, lang) {
    var rules = HL[lang] || [];
    var out = escapeHtml(code);
    // 先把注释/string 占位，避免后续规则二次命中
    var slots = [];
    out = out.replace(rules[0][0], function (m) {
      slots.push('<span class="c">' + m + '</span>');
      return "\u0000" + (slots.length - 1) + "\u0000";
    });
    if (rules[1]) {
      out = out.replace(rules[1][0], function (m) {
        slots.push('<span class="s">' + m + '</span>');
        return "\u0000" + (slots.length - 1) + "\u0000";
      });
    }
    if (rules[2]) {
      out = out.replace(rules[2][0], function (m) {
        slots.push('<span class="k">' + m + '</span>');
        return "\u0000" + (slots.length - 1) + "\u0000";
      });
    }
    if (rules[3]) {
      out = out.replace(rules[3][0], function (m) {
        slots.push('<span class="f">' + m + '</span>');
        return "\u0000" + (slots.length - 1) + "\u0000";
      });
    }
    return out.replace(/\u0000(\d+)\u0000/g, function (_, i) { return slots[+i]; });
  }

  function showSnippet(i) {
    var s = SNIPPETS[i];
    if (!s) return;
    if (nameBox) nameBox.textContent = s.name;
    if (codeBox) codeBox.innerHTML = highlight(s.code, s.lang);
    if (tabs) {
      Array.prototype.forEach.call(tabs.querySelectorAll("button"), function (b, k) {
        b.classList.toggle("active", k === i);
      });
    }
  }

  if (tabs) {
    SNIPPETS.forEach(function (s, i) {
      var b = document.createElement("button");
      b.textContent = s.name;
      b.addEventListener("click", function () { showSnippet(i); });
      tabs.appendChild(b);
    });
    showSnippet(0);
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var s = SNIPPETS[Array.prototype.indexOf.call(tabs.querySelectorAll("button.active"), tabs.querySelectorAll("button")[0])];
      if (!s) return;
      var done = function () {
        copyBtn.textContent = "已复制";
        copyBtn.classList.add("done");
        setTimeout(function () { copyBtn.textContent = "复制"; copyBtn.classList.remove("done"); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s.code).then(done).catch(function () { fallbackCopy(s.code, done); });
      } else {
        fallbackCopy(s.code, done);
      }
    });
  }

  function fallbackCopy(text, cb) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); cb(); } catch (e) { /* 忽略 */ }
    document.body.removeChild(ta);
  }

  /* ---------- 主题切换（记忆到 localStorage） ---------- */
  var themeBtn = document.getElementById("themeBtn");
  var themeIcon = document.getElementById("themeIcon");
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    if (themeIcon) themeIcon.textContent = t === "light" ? "☀" : "◐";
    try { localStorage.setItem("ys-theme", t); } catch (e) { /* 忽略 */ }
  }
  var saved = null;
  try { saved = localStorage.getItem("ys-theme"); } catch (e) { /* 忽略 */ }
  applyTheme(saved || "dark");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "light" ? "dark" : "light");
    });
  }

  /* ---------- 数字滚动 ---------- */
  function countUp(el, target) {
    var start = null, dur = 900;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var counters = [
    [document.getElementById("fProjects"), PROJECTS.length],
    [document.getElementById("fSnips"), SNIPPETS.length],
    [document.getElementById("fStack"), 8]
  ];
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        var target = parseInt(el.dataset.target || "0", 10);
        if (target) countUp(el, target);
        io.unobserve(el);
      });
    }, { threshold: 0.4 });
    counters.forEach(function (c) {
      if (!c[0]) return;
      c[0].dataset.target = c[1];
      io.observe(c[0]);
    });
  }

  /* ---------- 滚动进场 ---------- */
  var revealTargets = document.querySelectorAll(".sec-title, .filters, .cards, .stack-grid, .snip-tabs, .snip-wrap, .timeline li, .contact-card");
  Array.prototype.forEach.call(revealTargets, function (el) { el.classList.add("reveal"); });
  if ("IntersectionObserver" in window) {
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io2.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    Array.prototype.forEach.call(revealTargets, function (el) { io2.observe(el); });
  } else {
    Array.prototype.forEach.call(revealTargets, function (el) { el.classList.add("in"); });
  }

  /* ---------- 导航当前项高亮 ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll("#nav a"));
  var sections = navLinks.map(function (a) { return document.querySelector(a.getAttribute("href")); }).filter(Boolean);
  function onScroll() {
    var y = window.scrollY + 120;
    var cur = null;
    sections.forEach(function (sec) { if (sec.offsetTop <= y) cur = sec.id; });
    navLinks.forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("href") === "#" + cur);
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();
