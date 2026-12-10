// Template bitrix24 (cloud + self-hosted) – gộp từ dữ liệu cũ (chốt 2026-12-10, note.md §10.12):
//   template cũ `bitrixselfhost` (webhook /rest/{user}/{code}/<method>.json) + nhóm endpoint cũ `bitrix24`, `bitrix`
//   + host tự cài `home.thuanphong.vn` (trùng định dạng bitrix24).
// Mỗi REST method = 1 endpoint (tên theo chức năng); tên cũ giữ trong `aliases` dạng "<nguồn>:<tên cũ>"
// (nguồn = bitrix24 | bitrix | bitrixselfhost; thuanphong dùng tên của bitrix24) để các bước/tab cũ vẫn chạy.
// Trạng thái theo apidocs.bitrix24.com (tra 2026-12-10):
//   - crm.activity.add: ngừng phát triển → crm.activity.todo.add
//   - crm.contact/company/deal/lead.* (REST 2): ngừng phát triển, vẫn chạy → REST 3.0
// Xác thực: connector chọn `config.authMode`
//   webhook – url /rest/{webhookUser}/{webhookCode}/<method>.json (bản tự cài và cloud)
//   oauth   – url /rest/<method>.json, thêm body `auth` = access_token
const DOC = "https://apidocs.bitrix24.com/api-reference/";
type Ep = {
  name: string;
  op: "read" | "write";
  rest: string;
  aliases: string[];
  status: "active" | "eol";
  replacement: string | null;
  doc: string;
  body: string[];
};
const ep = (
  name: string,
  op: Ep["op"],
  rest: string,
  aliases: string[],
  doc: string,
  body: string[],
  status: Ep["status"] = "eol",
  replacement: string | null = "REST 3.0",
): Ep => ({ name, op, rest, aliases, status, replacement, doc: DOC + doc, body });

const EPS: Ep[] = [
  ep(
    "list_contact",
    "read",
    "crm.contact.list",
    [
      "bitrix24:search_contact_bitrix",
      "bitrixselfhost:get_list_contact",
      "bitrixselfhost:search_contact_bitrix",
    ],
    "crm/contacts/crm-contact-list.html",
    [
      "filter",
      "select",
      "order",
      "start",
    ],
  ),
  ep(
    "get_contact",
    "read",
    "crm.contact.get",
    ["bitrix24:get_detail_bitrix", "bitrixselfhost:get_contact_by_id"],
    "crm/contacts/crm-contact-get.html",
    ["id"],
  ),
  ep(
    "add_contact",
    "write",
    "crm.contact.add",
    ["bitrix24:create_contact_bitrix", "bitrixselfhost:create_contact_bitrix"],
    "crm/contacts/crm-contact-add.html",
    ["fields", "params"],
  ),
  ep(
    "get_contact_companies",
    "read",
    "crm.contact.company.items.get",
    ["bitrix24:search_company_bitrix"],
    "crm/contacts/company/crm-contact-company-items-get.html",
    ["id"],
  ),
  ep(
    "get_company",
    "read",
    "crm.company.get",
    ["bitrix24:get_company_bitrix", "bitrixselfhost:get_company_by_id"],
    "crm/companies/crm-company-get.html",
    ["id"],
  ),
  ep(
    "list_company",
    "read",
    "crm.company.list",
    ["bitrixselfhost:get_list_company", "bitrixselfhost:search_company_bitrix"],
    "crm/companies/crm-company-list.html",
    [
      "filter",
      "select",
      "order",
      "start",
    ],
  ),
  ep("get_deal", "read", "crm.deal.get", ["bitrixselfhost:get_deal_by_id"], "crm/deals/crm-deal-get.html", [
    "id",
  ]),
  ep(
    "list_deal",
    "read",
    "crm.deal.list",
    ["bitrix24:search_deal_bitrix", "bitrixselfhost:get_list_deal"],
    "crm/deals/crm-deal-list.html",
    [
      "filter",
      "select",
      "order",
      "start",
    ],
  ),
  ep("get_lead", "read", "crm.lead.get", ["bitrixselfhost:get_lead_by_id"], "crm/leads/crm-lead-get.html", [
    "id",
  ]),
  ep(
    "list_lead",
    "read",
    "crm.lead.list",
    ["bitrixselfhost:search_lead_bitrix"],
    "crm/leads/crm-lead-list.html",
    ["filter", "select", "order", "start"],
  ),
  ep(
    "add_activity",
    "write",
    "crm.activity.add",
    ["bitrix24:create_calllog_bitrix", "bitrixselfhost:create_calllog"],
    "crm/timeline/activities/activity-base/crm-activity-add.html",
    ["fields"],
    "eol",
    "crm.activity.todo.add",
  ),
  ep(
    "list_activity",
    "read",
    "crm.activity.list",
    ["bitrixselfhost:get_list_callog"],
    "crm/timeline/activities/activity-base/crm-activity-list.html",
    ["filter", "select", "order", "start"],
    "active",
    null,
  ),
  ep(
    "add_comment",
    "write",
    "crm.timeline.comment.add",
    ["bitrix24:create_comment_bitrix", "bitrixselfhost:create_comment"],
    "crm/timeline/comments/crm-timeline-comment-add.html",
    ["fields"],
    "active",
    null,
  ),
  ep(
    "get_comment",
    "read",
    "crm.timeline.comment.get",
    ["bitrixselfhost:get_comment_by_id"],
    "crm/timeline/comments/crm-timeline-comment-get.html",
    ["id"],
    "active",
    null,
  ),
  ep(
    "list_comment",
    "read",
    "crm.timeline.comment.list",
    [
      "bitrix24:search_comment_bitrix",
      "bitrixselfhost:get_list_comment",
      "bitrixselfhost:search_comment_bitrix",
    ],
    "crm/timeline/comments/crm-timeline-comment-list.html",
    ["filter", "select", "order", "start"],
    "active",
    null,
  ),
  ep(
    "get_user",
    "read",
    "user.get",
    ["bitrix:get_user_bitrix", "bitrixselfhost:get_user"],
    "user/user-get.html",
    ["ID", "FILTER", "sort", "order"],
    "active",
    null,
  ),
];

export const BITRIX24_TEMPLATE = {
  name: "bitrix24",
  version: "1.0.0",
  family: "bitrix24",
  edition: "selfhosted",
  label: "Bitrix24",
  description:
    "Bitrix24 REST (cloud và tự cài) – webhook hoặc OAuth; gộp bitrixselfhost, bitrix24, bitrix, thuanphong",
  market: { publisher: "gcalls", visibility: "public", tenants: [] as string[], status: "published" },
  auth: {
    method: "bitrix24",
    parameters: [
      {
        name: "host",
        in: "url",
        label: "Địa chỉ Bitrix24 (https://ten.bitrix24.vn hoặc domain tự cài)",
        secret: false,
        exposure: "server",
      },
      { name: "authMode", in: null, label: "webhook | oauth", secret: false, exposure: "server" },
      { name: "webhookUser", in: "path", label: "ID user của webhook", secret: false, exposure: "server" },
      { name: "webhookCode", in: "path", label: "Mã webhook", secret: true, exposure: "server" },
      {
        name: "access_token",
        in: "body",
        label: "OAuth access token (khi authMode = oauth)",
        secret: true,
        exposure: "server",
      },
    ],
    endpoint: null,
  },
  endpoints: EPS.map((e) => ({
    name: e.name,
    op: e.op,
    method: "POST",
    url: `{host}/rest/{authPath}/${e.rest}.json`,
    transport: "relay",
    restMethod: e.rest,
    parameters: Object.fromEntries(e.body.map((b) => [b, "body"])),
    aliases: e.aliases,
    status: e.status,
    replacement: e.replacement,
    doc: e.doc,
  })),
  provides: [] as string[],
  channels: {},
  tab: { label: "Bitrix24", script: null },
  hardParams: { authPath: { webhook: "{webhookUser}/{webhookCode}", oauth: "" } },
};
