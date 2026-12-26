# 虚拟页表

`@crystal/pages` 把一棵四叉树映射到固定数量的物理页槽。层级 0 是常驻根页，层级 n 的每边有 2ⁿ 页。支持 0 到 10 级。层内从左上角按行编号，层首编号是 (4ⁿ − 1) / 3。纹理和阴影可以各用一张表，各自维护内容和预算。

- `PagePool.update(ids, maxWrites)` 按优先级接受去重后的请求，返回本帧必须写入的页和槽。首次调用先写入根页。淘汰顺序取决于最后一次请求，当前优先集合受保护。
- `pool.table[id]` 为零表示未映射，其他值等于槽号加一。`lookup(id)` 逐级回退到最近的已映射祖先。`invalidate(id)` 清除一个映射，无参数时全部清除。物理池的容量保持不变。
- `pool.remap(translate)` 在不搬运物理页的情况下重排虚拟页号。回调返回新页号，返回 `undefined` 时释放该槽。目标不可重复，根页只能保留或清除。映射校验失败时保留原表。下一次 `PageTable.update` 上传变动区域。
- `PageTable` 使用相同的调度器。它将变化范围上传到 GPU，以每页一位收集请求，并交替使用两个读回缓冲。繁忙时将反馈保留到下次读回。CPU 表、GPU 映射、反馈和读回缓冲通过可选的 `memory` 计费。池的所有者另外登记实际载荷。

```ts
const pages = new PageTable(device, { maxLevel: 6, capacity: 64, memory: engine.resources });
for (const { id, slot } of pages.update(wanted, 4)) writeTile(id, slot);
draw(encoder, pages.table, pages.feedback);
const read = pages.capture(encoder);
device.queue.submit([encoder.finish()]);
const requested = await read();
```

每张表在一次提交中使用同一个映射版本。在绘制前写完返回的槽，绘制后调用 `capture`，提交后调用它返回的函数一次。着色器通过 `atomicOr(&feedback[id >> 5u], 1u << (id & 31u))` 反馈需要的页。实际帧循环可异步使用上一帧的反馈，无需阻塞当前帧。卸载时调用 `destroy()`。
