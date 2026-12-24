// Only publishers with a feed contribute to recommendation batches.
export const sources = [
  {
    name: "Aeon",
    home: "https://aeon.co/",
    feed: "https://aeon.co/feed.rss",
    article: /^\/(essays|ideas)\/[^/]+\/?$/,
  },
  {
    name: "The Conversation",
    home: "https://theconversation.com/global",
    feed: "https://theconversation.com/global/articles.atom",
    article: /^\/[\w-]+-\d{4,}\/?$/,
  },
  {
    name: "Quanta Magazine",
    home: "https://www.quantamagazine.org/",
    feed: "https://www.quantamagazine.org/feed/",
    article: /^\/[\w-]+-\d{8}\/?$/,
  },
  {
    name: "The Marginalian",
    home: "https://www.themarginalian.org/",
    feed: "https://www.themarginalian.org/feed/",
    article: /^\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/?$/,
  },
  { name: "Gates Notes", home: "https://www.gatesnotes.com/home" },
];
export const publishers = sources.filter((source) => source.feed);
