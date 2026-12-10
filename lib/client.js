window.__ModuleLoader__.load({id:"dsh-openai-bridge",factory:(require)=>{var module={exports:{}};var exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_zod2 = require("zod");

// src/client/contracts.ts
var import_zod = require("zod");
var options = import_zod.z.object({
  enabled: import_zod.z.boolean(),
  host: import_zod.z.string(),
  port: import_zod.z.number(),
  defaultMode: import_zod.z.enum(["none", "managed"]),
  defaultModel: import_zod.z.string(),
  defaultEffort: import_zod.z.string(),
  defaultPreset: import_zod.z.string(),
  systemPrompt: import_zod.z.string(),
  idleMs: import_zod.z.number(),
  maxAgents: import_zod.z.number(),
  timeoutMs: import_zod.z.number(),
  bodyBytes: import_zod.z.number(),
  requestsPerMinute: import_zod.z.number()
});
var session = import_zod.z.object({
  id: import_zod.z.string(),
  client_id: import_zod.z.string(),
  model: import_zod.z.string(),
  status: import_zod.z.string(),
  agent_preset: import_zod.z.string().nullable(),
  last_active_at: import_zod.z.number()
});
var overview = import_zod.z.object({
  options,
  revision: import_zod.z.number(),
  clients: import_zod.z.array(import_zod.z.string()),
  sessions: import_zod.z.array(session),
  address: import_zod.z.object({ host: import_zod.z.string(), port: import_zod.z.number() }).nullable(),
  listenerError: import_zod.z.boolean(),
  activeAgents: import_zod.z.number(),
  stats: import_zod.z.object({
    requests: import_zod.z.number(),
    successes: import_zod.z.number(),
    failures: import_zod.z.number(),
    concurrent: import_zod.z.number()
  })
});
var inventory = import_zod.z.object({
  models: import_zod.z.array(
    import_zod.z.object({
      id: import_zod.z.string(),
      name: import_zod.z.string(),
      owned_by: import_zod.z.string(),
      efforts: import_zod.z.array(import_zod.z.object({ id: import_zod.z.string(), name: import_zod.z.string() }))
    })
  ),
  presets: import_zod.z.array(
    import_zod.z.object({ id: import_zod.z.string(), name: import_zod.z.string(), broken: import_zod.z.string() })
  )
});

// src/client/index.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var tabs = [
  { value: "service", label: "\u670D\u52A1\u914D\u7F6E" },
  { value: "models", label: "\u6A21\u578B\u914D\u7F6E" },
  { value: "sessions", label: "\u4F1A\u8BDD\u7BA1\u7406" },
  { value: "status", label: "\u8FD0\u884C\u72B6\u6001" }
];
var card = {
  padding: "4px 16px",
  border: "1px solid var(--dsw-alias-settings-card-stroke)",
  borderRadius: "var(--dsw-radius-xl)",
  background: "var(--dsw-alias-settings-card-fill)"
};
var row = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  padding: "10px 0",
  flexWrap: "wrap"
};
var selectStyle = {
  font: "inherit",
  color: "inherit",
  background: "var(--dsw-alias-settings-card-fill)",
  maxWidth: "100%",
  padding: 5,
  border: "1px solid var(--dsw-alias-settings-card-stroke)",
  borderRadius: 6
};
function Field({ label, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: row, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: label }),
    children
  ] });
}
function Form({
  initial,
  revision,
  call,
  saved,
  mode,
  models
}) {
  const [v, set] = (0, import_react.useState)(initial), [message, note] = (0, import_react.useState)(""), [busy, wait] = (0, import_react.useState)(false);
  const edit = (k, value) => {
    set((old) => ({ ...old, [k]: value }));
    note("");
  };
  const model = models.models.find((m) => m.id === v.defaultModel);
  async function save() {
    wait(true);
    try {
      await call({ action: "save", options: v, revision });
      await saved();
      note("\u5DF2\u4FDD\u5B58");
    } catch (e) {
      note(String(e));
    } finally {
      wait(false);
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: card, children: mode === "service" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u542F\u7528 API \u670D\u52A1", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          type: "checkbox",
          checked: v.enabled,
          onChange: (e) => edit("enabled", e.target.checked)
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u9ED8\u8BA4\u6A21\u578B", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: v.defaultModel || "\u7531\u8BF7\u6C42\u6307\u5B9A" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u76D1\u542C\u5730\u5740", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          value: v.host,
          onChange: (e) => edit("host", e.target.value)
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u9ED8\u8BA4\u8C03\u7528\u6A21\u5F0F", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "select",
        {
          style: selectStyle,
          value: v.defaultMode,
          onChange: (e) => edit(
            "defaultMode",
            e.target.value === "managed" ? "managed" : "none"
          ),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "none", children: "One-shot" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "managed", children: "Managed" })
          ]
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u9ED8\u8BA4 Agent Preset", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "select",
        {
          style: selectStyle,
          value: v.defaultPreset,
          onChange: (e) => edit("defaultPreset", e.target.value),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u4F7F\u7528 DSH \u9ED8\u8BA4\u503C" }),
            models.presets.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: p.id, disabled: !!p.broken, children: p.name }, p.id))
          ]
        }
      ) }),
      [
        ["port", "\u76D1\u542C\u7AEF\u53E3"],
        ["idleMs", "\u95F2\u7F6E\u56DE\u6536\uFF08\u6BEB\u79D2\uFF09"],
        ["maxAgents", "\u6700\u5927\u6D3B\u52A8 Agent \u6570"],
        ["timeoutMs", "\u8BF7\u6C42\u8D85\u65F6\uFF08\u6BEB\u79D2\uFF09"],
        ["bodyBytes", "\u8BF7\u6C42\u4F53\u4E0A\u9650\uFF08\u5B57\u8282\uFF09"],
        ["requestsPerMinute", "\u6BCF\u5BA2\u6237\u7AEF\u6BCF\u5206\u949F\u8BF7\u6C42\u6570"]
      ].map(([k, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          type: "number",
          min: 1,
          value: v[k],
          onChange: (e) => edit(k, Number(e.target.value))
        }
      ) }, k)),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "One-shot \u9ED8\u8BA4\u7CFB\u7EDF\u63D0\u793A", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          value: v.systemPrompt,
          onChange: (e) => edit("systemPrompt", e.target.value)
        }
      ) })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u9ED8\u8BA4 Provider / Model", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "select",
        {
          style: selectStyle,
          value: v.defaultModel,
          onChange: (e) => set({ ...v, defaultModel: e.target.value, defaultEffort: "" }),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u7531\u8BF7\u6C42\u6307\u5B9A" }),
            models.models.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: m.id, children: [
              m.owned_by,
              " / ",
              m.name
            ] }, m.id))
          ]
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u9ED8\u8BA4\u63A8\u7406\u5F3A\u5EA6", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "select",
        {
          style: selectStyle,
          disabled: !model?.efforts.length,
          value: v.defaultEffort,
          onChange: (e) => edit("defaultEffort", e.target.value),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u9002\u914D\u5668\u9ED8\u8BA4" }),
            model?.efforts.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: e.id, children: e.name }, e.id))
          ]
        }
      ) }),
      model && !model.efforts.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u8BE5\u6A21\u578B\u7684\u9002\u914D\u5668\u672A\u516C\u5E03\u53EF\u9009\u63A8\u7406\u7B49\u7EA7\u3002" }),
      !models.models.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "DSH \u5C1A\u672A\u516C\u5E03\u6A21\u578B\u3002\u8BF7\u5148\u5728\u5BBF\u4E3B\u7684\u6A21\u578B\u8BBE\u7F6E\u4E2D\u914D\u7F6E Provider\u3002" }),
      models.models.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: m.id }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: m.efforts.map((e) => e.name).join(" \xB7 ") || "\u65E0\u53EF\u9009\u63A8\u7406\u7B49\u7EA7" })
      ] }, m.id))
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "primary", disabled: busy, onClick: () => void save(), children: "\u4FDD\u5B58\u914D\u7F6E" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", children: message })
    ] })
  ] });
}
function Keys({
  clients,
  call,
  reload
}) {
  const [client, set] = (0, import_react.useState)(""), [prompt, ask] = (0, import_react.useState)(false), [key, show] = (0, import_react.useState)(""), [error, note] = (0, import_react.useState)("");
  async function rotate() {
    ask(false);
    show("");
    try {
      const r = import_zod2.z.object({ key: import_zod2.z.string() }).parse(await call({ action: "rotate", client }));
      show(r.key);
      await reload();
    } catch (e) {
      note(String(e));
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u5BA2\u6237\u7AEF API Key" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      clients.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: c }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" })
      ] }, c)),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, { label: "\u5BA2\u6237\u7AEF\u6807\u8BC6", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          value: client,
          onChange: (e) => {
            set(e.target.value);
            ask(false);
            show("");
          }
        }
      ) }),
      prompt ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
        "\u4E3A ",
        client,
        " \u751F\u6210\u5BC6\u94A5\uFF1F\u73B0\u6709\u5BC6\u94A5\u4F1A\u7ACB\u5373\u5931\u6548\u3002",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void rotate(), children: "\u786E\u8BA4\u751F\u6210" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => ask(false), children: "\u8FD4\u56DE" })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Button,
        {
          disabled: !client,
          onClick: () => {
            show("");
            ask(true);
          },
          children: "\u751F\u6210\u6216\u8F6E\u6362\u5BC6\u94A5"
        }
      ),
      key && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u8BF7\u590D\u5236\u672C\u6B21\u751F\u6210\u7684\u5BC6\u94A5\uFF0C\u5173\u95ED\u540E\u65E0\u6CD5\u518D\u6B21\u67E5\u770B\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { style: { overflowWrap: "anywhere", userSelect: "all" }, children: key }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => show(""), children: "\u5173\u95ED" })
      ] }),
      error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", children: error })
    ] })
  ] });
}
function Sessions({
  rows,
  call,
  reload
}) {
  const [details, show] = (0, import_react.useState)(""), [pending, ask] = (0, import_react.useState)(), [error, note] = (0, import_react.useState)("");
  async function run(s, op) {
    try {
      const r = await call({
        action: "session",
        op,
        client: s.client_id,
        id: s.id
      });
      show(op === "details" ? JSON.stringify(r, null, 2) : "");
      await reload();
    } catch (e) {
      note(String(e));
    } finally {
      ask(void 0);
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      !rows.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5C1A\u65E0\u6865\u63A5\u4F1A\u8BDD\u3002" }),
      rows.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "article",
        {
          style: { padding: "12px 0" },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: s.id }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
              s.client_id,
              " \xB7 ",
              s.agent_preset ?? "\u5BBF\u4E3B\u7EC4\u5408",
              " \xB7 ",
              s.model,
              " \xB7",
              " ",
              s.status,
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: new Date(s.last_active_at).toLocaleString() })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void run(s, "details"), children: "\u8BE6\u60C5\u4E0E\u5386\u53F2" }),
            [
              ["cancel", "\u53D6\u6D88\u4EFB\u52A1"],
              ["close", "\u5173\u95ED Agent"],
              ["reset", "\u91CD\u7F6E"],
              ["delete", "\u5220\u9664"]
            ].map(([op, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                disabled: op === "cancel" && s.status !== "running",
                onClick: () => ask({ s, op, label }),
                children: label
              },
              op
            ))
          ]
        },
        JSON.stringify([s.client_id, s.id])
      ))
    ] }),
    pending && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "alert", style: card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
        "\u786E\u8BA4\u5BF9 ",
        pending.s.client_id,
        " / ",
        pending.s.id,
        " \u6267\u884C\u201C",
        pending.label,
        "\u201D\uFF1F\u91CD\u7F6E\u6216\u5220\u9664\u4F1A\u89E3\u9664\u539F\u751F\u4F1A\u8BDD\u6620\u5C04\uFF0CDSH \u4FDD\u7559\u539F\u59CB\u65E5\u5FD7\u3002"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void run(pending.s, pending.op), children: "\u786E\u8BA4" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => ask(void 0), children: "\u8FD4\u56DE" })
    ] }),
    details && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" }, children: details }),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", children: error })
  ] });
}
function Panel({ call }) {
  const [tab, pick] = (0, import_react.useState)("service"), [info, set] = (0, import_react.useState)(), [error, note] = (0, import_react.useState)(""), [models, list] = (0, import_react.useState)({
    models: [],
    presets: []
  });
  const reload = async () => {
    set(overview.parse(await call({ action: "overview" })));
  };
  (0, import_react.useEffect)(() => {
    let live = true;
    const load = async () => {
      try {
        const v = overview.parse(await call({ action: "overview" }));
        if (live) set(v);
      } catch (e) {
        if (live) note(String(e));
      }
    };
    void load();
    void call({ action: "catalog" }).then((v) => {
      if (live) list(inventory.parse(v));
    }).catch((e) => {
      if (live) note(String(e));
    });
    const timer = tab === "status" || tab === "sessions" ? setInterval(() => void load(), 3e3) : void 0;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [tab, call]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "section",
    {
      style: {
        display: "grid",
        gap: 16,
        minWidth: 0,
        color: "var(--dsw-alias-label-primary)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { style: { fontSize: 18, fontWeight: 500, margin: "8px 0" }, children: "OpenAI Bridge" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.SegmentedControl,
          {
            id: "bridge-tabs",
            value: tab,
            options: tabs,
            onChange: pick,
            label: "OpenAI Bridge \u8BBE\u7F6E"
          }
        ),
        error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "alert", children: error }),
        !info ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6B63\u5728\u8BFB\u53D6\u5BBF\u4E3B\u914D\u7F6E\u2026" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          (tab === "service" || tab === "models") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            Form,
            {
              initial: info.options,
              revision: info.revision,
              mode: tab,
              models,
              call,
              saved: reload
            },
            tab + info.revision
          ),
          tab === "service" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Keys, { clients: info.clients, call, reload }),
          tab === "sessions" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sessions, { rows: info.sessions, call, reload }),
          tab === "status" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: card, children: Object.entries({
            "HTTP \u670D\u52A1": info.address ? "\u76D1\u542C\u4E2D" : info.listenerError ? "\u76D1\u542C\u5931\u8D25" : "\u5DF2\u505C\u6B62",
            \u76D1\u542C\u5730\u5740: info.address ? info.address.host + ":" + info.address.port : "\u2014",
            "\u6D3B\u52A8 Agent": info.activeAgents,
            \u7D2F\u8BA1\u8BF7\u6C42: info.stats.requests,
            \u6210\u529F: info.stats.successes,
            \u5931\u8D25: info.stats.failures,
            \u5F53\u524D\u5E76\u53D1: info.stats.concurrent
          }).map(([k, v]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: row, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: k }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: v })
          ] }, k)) })
        ] })
      ]
    }
  );
}
var inject = ["slots", "connection"];
function apply(ctx) {
  const call = async (payload) => {
    const r = await ctx.connection.rpc.call(
      "/api",
      "dsh-openai-bridge",
      payload,
      AbortSignal.timeout(15e3)
    );
    if (!r.ok) throw new Error(r.error.message);
    return r.value;
  };
  ctx.slots.inject(
    "settings.section",
    () => ctx.slots.register(
      {
        name: "settings.section",
        id: "openai-bridge",
        order: 30,
        label: "OpenAI Bridge"
      },
      () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Panel, { call })
    )
  );
}
return module.exports;}});
