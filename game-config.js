const N=4, MAX_ROUND=60, HITS=3;

const SPEED={'蓝':1,'绿':1,'红':2,'黄':3,'紫':2};

const COLORS=[{n:'蓝',c:'#2f7fd0'},{n:'红',c:'#d8483f'},{n:'黄',c:'#e0a02c'},{n:'绿',c:'#4f9e57'},{n:'紫',c:'#7f77dd'}];

// 开局裂痕格式为 [q, r, 已敲次数]。各关用 initialHits 覆盖。
const INITIAL_HITS=[[-4,3,1],[0,-1,1],[4,-4,1],[-3,2,1],[-2,4,2],[-3,-1,2],[2,-4,2]];

// 统一赛制：所有题目都不规定炸球回合，给定球数与目标落洞球数一致，全程规避炸球、所有球一个不落。
// 每关球色不重复（3–5 球，最难 5 球 5 色），目标掉落顺序里也不会出现重复颜色。
// 不同题目之间只调整三个变量：初始盘面裂格数量、球数、球色组合（决定步幅）。
// ballColors 用 COLORS 下标；targetOrder 用球编号（0 起，从先掉到后掉，包含全部球）。
// 每关均已用生成器 + 引擎确认可达成目标顺序与零炸约束，解保存在 levels_solution.json。
const LEVELS=[
  {hits:3,initialHits:[[0,0,2],[2,-1,1],[-2,1,2]],ballColors:[0,1,2],targetOrder:[0,1,2]},
  {hits:3,initialHits:[[1,0,2],[-1,1,1],[0,-2,2]],ballColors:[0,1,2],targetOrder:[2,0,1]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1]],ballColors:[0,2,4],targetOrder:[1,0,2]},
  {hits:3,initialHits:[[1,-1,2],[-2,2,1]],ballColors:[1,2,3],targetOrder:[2,1,0]},
  {hits:3,initialHits:[[0,0,1]],ballColors:[0,1,4],targetOrder:[0,2,1]},
  {hits:3,initialHits:[[1,-1,2]],ballColors:[0,3,4],targetOrder:[2,0,1]},
  {hits:3,initialHits:[],ballColors:[1,2,4],targetOrder:[1,2,0]},
  {hits:3,initialHits:[],ballColors:[2,3,4],targetOrder:[0,1,2]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1],[-2,1,2]],ballColors:[0,1,2,3],targetOrder:[0,2,3,1]},
  {hits:3,initialHits:[[1,0,2],[-1,1,1],[0,-2,2]],ballColors:[0,1,2,3],targetOrder:[2,0,1,3]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1]],ballColors:[0,1,2,4],targetOrder:[3,1,0,2]},
  {hits:3,initialHits:[[1,-1,2],[-2,2,1]],ballColors:[0,1,2,4],targetOrder:[1,3,2,0]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1]],ballColors:[0,1,3,4],targetOrder:[2,0,3,1]},
  {hits:3,initialHits:[[0,0,1]],ballColors:[0,1,3,4],targetOrder:[3,2,0,1]},
  {hits:3,initialHits:[[1,-1,2]],ballColors:[0,2,3,4],targetOrder:[0,3,1,2]},
  {hits:3,initialHits:[[0,0,1]],ballColors:[1,2,3,4],targetOrder:[2,0,1,3]},
  {hits:3,initialHits:[],ballColors:[0,1,2,3],targetOrder:[1,2,0,3]},
  {hits:3,initialHits:[],ballColors:[0,1,2,4],targetOrder:[2,3,0,1]},
  {hits:3,initialHits:[],ballColors:[0,1,3,4],targetOrder:[3,1,2,0]},
  {hits:3,initialHits:[],ballColors:[0,2,3,4],targetOrder:[1,3,0,2]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1]],ballColors:[1,2,3,4],targetOrder:[3,1,0,2]},
  {hits:3,initialHits:[[1,-1,2]],ballColors:[0,1,2,3],targetOrder:[0,3,2,1]},
  {hits:3,initialHits:[[0,0,1]],ballColors:[0,1,2,4],targetOrder:[1,0,3,2]},
  {hits:3,initialHits:[[1,0,2],[-1,1,1],[0,-2,2]],ballColors:[1,2,3,4],targetOrder:[2,3,1,0]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1],[-2,1,2]],ballColors:[0,1,2,3,4],targetOrder:[0,2,4,1,3]},
  {hits:3,initialHits:[[1,0,2],[-1,1,1],[0,-2,2]],ballColors:[0,1,2,3,4],targetOrder:[2,1,3,0,4]},
  {hits:3,initialHits:[[0,0,2],[2,-1,1]],ballColors:[0,1,2,3,4],targetOrder:[1,3,0,4,2]},
  {hits:3,initialHits:[[1,-1,2],[-2,2,1]],ballColors:[0,1,2,3,4],targetOrder:[3,0,2,4,1]},
  {hits:3,initialHits:[[0,0,1]],ballColors:[0,1,2,3,4],targetOrder:[0,2,4,1,3]},
  {hits:3,initialHits:[[1,-1,2]],ballColors:[0,1,2,3,4],targetOrder:[4,1,3,2,0]},
  {hits:3,initialHits:[],ballColors:[0,1,2,3,4],targetOrder:[2,0,3,1,4]},
  {hits:3,initialHits:[],ballColors:[0,1,2,3,4],targetOrder:[3,4,1,0,2]}
];

// 每关一组已验证的参考答案 [q, r, dir]，按球编号顺序；零炸且按目标顺序全部落洞。
// 自由布置玩法下可行解不唯一，这里是一组正确答案，非唯一解。
const SOLUTIONS=[
  [[4,-4,2],[2,-4,0],[2,0,0]],
  [[2,-2,4],[2,-4,1],[-4,4,5]],
  [[0,-1,3],[-1,-1,1],[-1,1,5]],
  [[0,-1,2],[-1,4,4],[1,-2,4]],
  [[0,3,3],[-2,3,1],[-2,-1,5]],
  [[0,-3,0],[-1,1,2],[1,-3,3]],
  [[-4,1,3],[4,-2,0],[-3,0,4]],
  [[-3,2,0],[1,2,5],[1,-2,4]],
  [[1,-3,5],[-2,4,5],[2,-1,0],[3,-3,5]],
  [[-3,3,1],[-1,1,3],[0,-3,5],[1,-2,1]],
  [[2,-3,3],[-1,1,1],[0,-1,4],[3,0,0]],
  [[-2,0,4],[1,2,4],[-1,-2,5],[3,0,2]],
  [[0,-4,4],[-3,4,1],[1,-2,4],[2,-3,2]],
  [[3,-4,2],[4,-2,0],[-3,1,0],[3,1,3]],
  [[-2,1,4],[2,1,4],[-3,2,2],[1,3,4]],
  [[-1,-1,4],[1,-2,5],[2,1,2],[-4,4,2]],
  [[-4,2,5],[-3,2,0],[3,-1,5],[3,1,1]],
  [[0,-4,0],[1,-4,3],[-1,-2,0],[0,4,1]],
  [[4,-3,4],[-2,3,3],[0,3,3],[1,-3,4]],
  [[0,2,3],[-2,4,1],[-3,-1,2],[4,-4,0]],
  [[-1,0,4],[-2,1,1],[4,-3,4],[4,-4,2]],
  [[-1,4,3],[-3,4,3],[1,0,1],[1,2,4]],
  [[3,1,2],[-1,-3,0],[-4,3,5],[2,1,2]],
  [[3,1,5],[0,1,5],[4,-2,4],[-1,4,5]],
  [[0,4,1],[-2,0,2],[-1,-3,5],[0,-2,2],[1,3,0]],
  [[2,1,5],[-2,2,0],[0,2,4],[3,0,1],[0,3,2]],
  [[1,-3,1],[-4,2,4],[-1,-3,2],[0,-4,5],[-3,4,5]],
  [[3,-3,5],[-4,2,3],[-4,3,1],[-1,4,4],[1,1,0]],
  [[0,-1,5],[0,1,5],[4,0,4],[0,0,4],[3,0,0]],
  [[-2,-1,3],[1,-2,1],[4,-3,3],[1,0,3],[3,-3,4]],
  [[-3,4,2],[2,-4,2],[-2,-2,4],[-4,4,3],[1,-4,4]],
  [[-3,4,3],[-4,4,5],[-1,3,0],[-4,2,3],[2,-4,1]]
];
