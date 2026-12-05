# water-near

巴黎饮水点地图。数据：Eau de Paris（官方）+ OpenStreetMap（补充），均为 ODbL。

- `pipeline/`：拉取并合并数据，生成 `web/data/points.json`（不入库）
- `web/`：静态前端（Leaflet）
- `test/`：合并逻辑单测（`node --test test/merge.test.mjs`）
- 部署：Cloudflare Workers 静态资源，Git 集成（Build command `node pipeline/build-data.mjs`，Deploy command `npx wrangler deploy`，Production branch `main`）
