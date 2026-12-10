// Integrator cũ bị loại khi chuyển P3 (chốt 2026-12-10, nguồn: task p3-health – T2 DNS không còn;
// icanread/iris: timeout cả từ runner nước ngoài lẫn từ máy ở VN).
// Mapper bỏ qua các id này và ghi vào rejected với lý do; dữ liệu gốc vẫn còn trong third-party-service / backup.
export const P3_EXCLUDED_INTEGRATORS: Record<string, string> = {
  "61bc33d09423cf001b12579f": "euoHUN92aY · thuanphong (home.thuanphong.vn) – DNS không còn",
  "61a480e2f53b9a001bc2d10f": "r1Tlh85p@ · bitrix24 {domain} + thuanphong – DNS không còn",
  "62c99ba97f5951001be6776a": "r1Tlh85p@ · nhanh (graph.nhanh.vn) – DNS không còn",
  "62e374587f5951001be6779e": "r1Tlh85p@ · salesforce {domain} – DNS không còn",
  "634f62947224ac001b39059d": "rTGkDjoLU · odoo {domain} – DNS không còn",
  "633e80c8ea9d262321ece69d": "WuKF23ogQ · salesforce {domain} – DNS không còn",
  "621a53cc6f89c6925194396c": "r1Tlh85p@ · icanread (api-vn.icanread.asia) – timeout cả từ VN",
  "625a4b6952b0a47a372f8519": "r1Tlh85p@ · iris {domain} – timeout cả từ VN",
};

// Bản ghi collection nhà cung cấp (thế hệ 1) bị loại – khoá "<collection>:<idCallcenter>" (mỗi cặp chỉ có 1 doc).
export const P3_EXCLUDED_PROVIDERS: Record<string, string> = {
  "sapo:r1Tlh85p@": "store Becksport – khác hẳn 3 connector sapo, bỏ (chốt 2026-12-10)",
  "nhanh:r1Tlh85p@": "trùng integrator nhanh đã loại (graph.nhanh.vn không còn)",
};
