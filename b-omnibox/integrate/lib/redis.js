// b-omnibox: bỏ Redis – token OAuth của integrator giữ trong bộ nhớ tiến trình (Cloud Run min-instances=1).
// Token gốc vẫn được lưu kèm cấu hình integrator (PUT /integrator/:id) nên khởi động lại sẽ lấy lại được.
const store = new Map();

module.exports = {
    getTokenRedis: async (name) => (store.has(name) ? store.get(name) : null),
    setTokenRedis: (name, token) => { store.set(name, token); },
};
