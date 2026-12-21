# 每小时场地电表功率同步交接

## 目标

每小时读取 Supabase `public.power_meter_readings`，按场地汇总电表总功率，
写入指定 Lark 多维表格。时间全程使用 UTC，不转换为北京时间（UTC+8）。

## 目标多维表格

链接：

<https://lusvtin5nygm.sg.larksuite.com/wiki/TvHGwk7ugi0hDgkfv8nlFUk4gNe?table=tblN68gd15XsPPcJ&view=vewboc2HBB>

- `base_token`: `OsCdbte6DavJPNsfOpDl4b32gMg`
- `table_id`: `tblN68gd15XsPPcJ`
- `view_id`: `vewboc2HBB`
- 表时区：`Etc/GMT`
- `时间` (`fldKW8JRGv`, datetime)：UTC 小时桶，例如 `2026-12-21T08:00:00Z`
- `场地` (`fldcObjnol`, select)：场地名，例如 `Blossom01`
- `电表总功率` (`fldfwMRnnu`, number)：按场地汇总并四舍五入到整数

如果目标表存在三列全空的占位记录，同步脚本会保留它，不会删除或复用。

## 数据源与计算口径

Supabase 表：`public.power_meter_readings`

使用字段：

- `site_id`
- `container_name`
- `hour_bucket`
- `recorded_at`
- `total_active_power`
- `has_error`

计算步骤：

1. 查询最近 6 个 UTC 小时桶，容忍上游延迟写入。
2. 排除 `has_error=true`、空功率、非数值功率和负功率。
3. 标准化场地名和矿箱号，例如 `2` / `C02` 统一为 `C02`。
4. 按 `场地 + 小时桶 + 矿箱` 去重，保留 `recorded_at` 最接近小时起点的一条；
   距离相同时保留更早的记录。
5. 按 `场地 + 小时桶` 求和，使用 `ROUND_HALF_UP` 四舍五入到整数。
6. 按 `(UTC 时间, 场地)` 幂等更新或创建目标表记录，不删除空占位记录。

## 运行依赖

- Python 3.7 及以上，仅使用标准库
- Node.js 20.19 及以上和 `lark-cli` 1.0.98 及以上
- `lark-cli` profile `miner-dashboard`，且用户身份具备
  `base:record:create`、`base:record:read`、`base:record:update` 权限
- 环境变量配置在部署环境：
  - `SUPABASE_URL`
  - `SUPABASE_KEY`

本地脚本默认读取被 `.gitignore` 排除的 `supabase.local.env`。
凭证、Lark token 和 secret 均不得提交到 GitHub。

## 部署命令

先预演：

```powershell
python sync_lark_meter_hourly.py --dry-run
```

单次正式同步：

```powershell
python sync_lark_meter_hourly.py
```

建议调度：

- 每小时运行一次，例如每小时第 5 分钟
- 调度时区无需额外换算，脚本内部始终按 UTC 计算窗口
- 单次超时建议至少 10 分钟
- 使用单实例执行，避免同一小时并发写入

脚本支持 `--hours`、`--env`、`--profile`、`--lark-cli`、`--retries` 等参数。
默认刷新最近 6 个 UTC 小时，可修正上游延后写入的数据。

Lark 或 Supabase 临时故障时，脚本会按指数退避重试；最终失败时返回非零退出码，
便于平台告警。部署方应将 stderr/stdout 写入运行日志，但不要记录环境变量或 token。

## 已完成的验收

2026-12-21 的真实数据完成过一次写入和一次重复运行验证：

- Supabase 最新小时桶：`2026-12-21T08:00:00Z`
- 写入 6 个 UTC 小时，共 30 条场地小时记录
- 第二次运行：`created=0, updated=0, unchanged=30`
- 空占位记录保留 1 条
- 表内回读最新小时：

| UTC 时间 | 场地 | 电表总功率 |
| --- | --- | ---: |
| `2026-12-21T08:00:00Z` | Blossom01 | 9473 |
| `2026-12-21T08:00:00Z` | May01 | 11720 |
| `2026-12-21T08:00:00Z` | Nimrod01 | 1805 |
| `2026-12-21T08:00:00Z` | Nimrod02 | 14628 |
| `2026-12-21T08:00:00Z` | WhiteOak01 | 31750 |

新增功能的测试：

```powershell
python -m unittest tests.test_sync_lark_meter_hourly -v
```
