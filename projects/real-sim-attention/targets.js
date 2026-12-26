export const cn = {
  "banana":"香蕉","bleach bottle":"漂白剂瓶","blue coffee can":"咖啡罐","bowl":"碗",
  "cracker box":"饼干盒","foam brick":"泡沫砖","gelatin box":"果冻盒","mug":"马克杯",
  "pitcher":"水壶","potted meat can":"午餐肉罐头","power drill":"电钻","pudding box":"布丁盒",
  "scissors":"剪刀","spring clamp":"弹簧夹","sugar box":"糖盒","tomato soup can":"番茄汤罐",
  "tuna fish can":"金枪鱼罐头","wooden block":"木块","yellow mustard bottle":"芥末瓶"
};
export const pairNames = s => s.words.map(w=>cn[w] || w);
export const serial = i => String(i+1).padStart(3,'0');
