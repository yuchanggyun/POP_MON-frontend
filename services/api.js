import axios from "axios";
const base = process.env.NEXT_PUBLIC_API_BASE || "";

const client = axios.create({
    baseURL: base + "/api",
    headers: { "Content-Type": "application/json" },
    timeout: 20000
});

export default {
    post: async (path, body) => {
        const res = await client.post(path, body);
        return res.data;
    },
    get: async (path, params) => {
        const res = await client.get(path, {params});
        return res.data;
    }
};
