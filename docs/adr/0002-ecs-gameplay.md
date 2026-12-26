# Gameplay 统一使用 ECS

玩家、关卡与计分状态都属于同一个世界，系统按固定阶段更新。关卡进度等唯一状态用单例组件表达，拥有者数量不为一时直接报错。独立信号和响应式状态库会引入第二套写入顺序，所以用 ECS 模拟步内的事件批次传递瞬时事实。每个系统自行读取本步已产生的事件，写入事件不会触发嵌套回调。

组件表达玩法，渲染批次与物理快照承载派生数据。静态装饰物可直接烘成网格和实例，无需为每片瓦创建玩法实体。渲染和物理仍可使用适合设备的存储。

依据见[玩法机制对照](https://github.com/the-loki/crystal/blob/9005be65ba5884be5141e3416eeb8c5704f3c222/docs/research/runtime.md)与[查询实测](../gameplay.md)。事件采用类似 [Bevy 缓冲消息](https://docs.rs/bevy_ecs/latest/bevy_ecs/message/trait.Message.html)的阶段式读取。为使回放顺序可解释，未采用[即时观察者](https://docs.rs/bevy_ecs/latest/bevy_ecs/observer/struct.Observer.html)。
