const fs = require('fs');
const file = './components/Step4ReportParsers.ts';
let content = fs.readFileSync(file, 'utf8');

const translations = {
  '/分析问题:\\s*(.+?)(?:\\n|$)/': '/Analysis Query:\\s*(.+?)(?:\\n|$)/',
  '/预测场景:\\s*(.+?)(?:\\n|$)/': '/Prediction Scenario:\\s*(.+?)(?:\\n|$)/',
  '/相关预测事实:\\s*(\\d+)/': '/Related Prediction Facts:\\s*(\\d+)/',
  '/涉及实体:\\s*(\\d+)/': '/Involved Entities:\\s*(\\d+)/',
  '/关系链:\\s*(\\d+)/': '/Relationship Chains:\\s*(\\d+)/',
  '/### 分析的子问题\\n([\\s\\S]*?)(?=\\n###|$)/': '/### Analyzed Sub-queries\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/### 【关键事实】[\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Key Facts\\\\][\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/### 【核心实体】\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Core Entities\\\\]\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/摘要:\\s*"?(.+?)"?(?:\\n|$)/': '/Summary:\\s*"?(.+?)"?(?:\\n|$)/',
  '/相关事实:\\s*(\\d+)/': '/Related Facts:\\s*(\\d+)/',
  '/### 【关系链】\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Relationship Chains\\\\]\\n([\\s\\S]*?)(?=\\n###|$)/',

  '/查询:\\s*(.+?)(?:\\n|$)/': '/Query:\\s*(.+?)(?:\\n|$)/',
  '/总节点数:\\s*(\\d+)/': '/Total Nodes:\\s*(\\d+)/',
  '/总边数:\\s*(\\d+)/': '/Total Edges:\\s*(\\d+)/',
  '/当前有效事实:\\s*(\\d+)/': '/Current Active Facts:\\s*(\\d+)/',
  '/历史\\/过期事实:\\s*(\\d+)/': '/Historical\\/Expired Facts:\\s*(\\d+)/',
  '/### 【当前有效事实】[\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Current Active Facts\\\\][\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/### 【历史\\/过期事实】[\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Historical\\/Expired Facts\\\\][\\s\\S]*?\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/### 【涉及实体】\\n([\\s\\S]*?)(?=\\n###|$)/': '/### \\\\[Involved Entities\\\\]\\n([\\s\\S]*?)(?=\\n###|$)/',

  '/\\*\\*采访主题:\\*\\*\\s*(.+?)(?:\\n|$)/': '/\\*\\*Interview Topic:\\*\\*\\s*(.+?)(?:\\n|$)/',
  '/\\*\\*采访人数:\\*\\*\\s*(\\d+)\\s*\\/\\s*(\\d+)/': '/\\*\\*Interview Count:\\*\\*\\s*(\\d+)\\s*\\/\\s*(\\d+)/',
  '/### 采访对象选择理由\\n([\\s\\S]*?)(?=\\n---\\n|\\n### 采访实录)/': '/### Rationale for Interviewee Selection\\n([\\s\\S]*?)(?=\\n---\\n|\\n### Interview Transcript)/',
  '/^-\\s*选择([^（(]+)(?:[（(]index\\s*=?\\s*\\d+[)）])?[：:]\\s*(.*)/': '/^-\\s*Select([^（(]+)(?:[（(]index\\s*=?\\s*\\d+[)）])?[：:]\\s*(.*)/',
  '/^未选|^综上|^最终选择/': '/^Not Selected|^In Summary|^Final Selection/',
  '/#### 采访 #\\d+:/': '/#### Interview #\\d+:/',
  '/_简介:\\s*([\\s\\S]*?)_\\n/': '/_Bio:\\s*([\\s\\S]*?)_\\n/',
  '/【Twitter平台回答】\\n?([\\s\\S]*?)(?=【Reddit平台回答】|$)/': '/\\\\[Twitter Platform Answer\\\\]\\n?([\\s\\S]*?)(?=\\\\[Reddit Platform Answer\\\\]|$)/',
  '/【Reddit平台回答】\\n?([\\s\\S]*?)$/': '/\\\\[Reddit Platform Answer\\\\]\\n?([\\s\\S]*?)$/',
  "'/（该平台未获得回复）/g'": "'(/No response received on this platform/g",
  "'（该平台未获得回复）'": "'No response received on this platform'",
  '/\\*\\*关键引言:\\*\\*\\n([\\s\\S]*?)(?=\\n---|\\n####|$)/': '/\\*\\*Key Quotes:\\*\\*\\n([\\s\\S]*?)(?=\\n---|\\n####|$)/',
  '/### 采访摘要与核心观点\\n([\\s\\S]*?)$/': '/### Interview Summary and Core Points\\n([\\s\\S]*?)$/',

  '/搜索查询:\\s*(.+?)(?:\\n|$)/': '/Search Query:\\s*(.+?)(?:\\n|$)/',
  '/找到\\s*(\\d+)\\s*条/': '/Found\\s*(\\d+)\\s*items/',
  '/### 相关事实:\\n([\\s\\S]*)$/': '/### Related Facts:\\n([\\s\\S]*)$/',
  '/### 相关边:\\n([\\s\\S]*?)(?=\\n###|$)/': '/### Related Edges:\\n([\\s\\S]*?)(?=\\n###|$)/',
  '/### 相关节点:\\n([\\s\\S]*?)(?=\\n###|$)/': '/### Related Nodes:\\n([\\s\\S]*?)(?=\\n###|$)/'
};

for (const [zh, en] of Object.entries(translations)) {
  content = content.replace(zh, en);
}

fs.writeFileSync(file, content);
console.log('Done');
