export const crawlerGroups=[
 {label:'Search engines',description:'Blocking these can reduce search visibility.',bots:[
  {name:'Google Search',id:'Googlebot'},{name:'Google Images',id:'Googlebot-Image'},{name:'Bing',id:'bingbot'},{name:'Yandex',id:'YandexBot'},{name:'Baidu',id:'Baiduspider'},{name:'Naver',id:'Yeti'},{name:'Apple Search',id:'Applebot'},{name:'DuckDuckGo',id:'DuckDuckBot'},{name:'Yahoo',id:'Slurp'}
 ]},
 {label:'AI crawlers',description:'Training, search, and retrieval controls are separate.',bots:[
  {name:'OpenAI training',id:'GPTBot'},{name:'ChatGPT search',id:'OAI-SearchBot'},{name:'Google AI use',id:'Google-Extended'},{name:'Anthropic training',id:'ClaudeBot'},{name:'Claude search',id:'Claude-SearchBot'},{name:'Perplexity search',id:'PerplexityBot'},{name:'Common Crawl',id:'CCBot'},{name:'Amazon',id:'Amazonbot'},{name:'Apple AI use',id:'Applebot-Extended'},{name:'Meta AI',id:'Meta-ExternalAgent'},{name:'Cohere',id:'cohere-ai'}
 ]},
 {label:'SEO & archive',description:'Manage third-party SEO research and archiving crawlers.',bots:[
  {name:'Ahrefs',id:'AhrefsBot'},{name:'Semrush',id:'SemrushBot'},{name:'Majestic',id:'MJ12bot'},{name:'Moz',id:'DotBot'},{name:'BLEXBot',id:'BLEXBot'},{name:'DataForSEO',id:'DataForSeoBot'},{name:'Internet Archive',id:'ia_archiver'}
 ]}
] as const;
export const crawlerIds=new Set<string>(crawlerGroups.flatMap(g=>g.bots.map(bot=>bot.id)));
export const trainingCrawlerIds=['GPTBot','Google-Extended','ClaudeBot','Applebot-Extended'] as const;
export const commonRestrictions=['/admin/','/account/','/checkout/','/cart/','/drafts/','/search?*'] as const;
