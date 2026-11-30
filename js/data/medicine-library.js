/*
 * E11 药品库（只读演示数据）
 * 用于搜索候选，不写入任何存储键，也不构成用药建议。
 * pinyin 为全拼小写，initials 为首字母小写，两者都参与匹配。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var ITEMS = [
    { name: '奥美拉唑肠溶胶囊', aliases: ['洛赛克'], pinyin: 'aomeilazuojiaonang', initials: 'amlzjn', defaultDosage: '20mg / 次', defaultFrequency: '每日 1 次，早餐前', category: '消化系统' },
    { name: '铝碳酸镁咀嚼片', aliases: ['达喜'], pinyin: 'lvtansuanmeijujuepian', initials: 'ltsmjjp', defaultDosage: '1 片 / 次', defaultFrequency: '每日 3 次，餐后', category: '消化系统' },
    { name: '多潘立酮片', aliases: ['吗丁啉'], pinyin: 'duopanlitongpian', initials: 'dpltn', defaultDosage: '10mg / 次', defaultFrequency: '每日 3 次，餐前', category: '消化系统' },
    { name: '蒙脱石散', aliases: ['思密达'], pinyin: 'mengtuoshisan', initials: 'mtss', defaultDosage: '3g / 次', defaultFrequency: '每日 3 次', category: '消化系统' },
    { name: '双歧杆菌三联活菌胶囊', aliases: ['培菲康'], pinyin: 'shuangqiganjunsanlianhuojun', initials: 'sqgjsllhj', defaultDosage: '2 粒 / 次', defaultFrequency: '每日 2 次', category: '消化系统' },
    { name: '雷贝拉唑钠肠溶片', aliases: ['波利特'], pinyin: 'leibeilazuonachangrongpian', initials: 'lblzncrp', defaultDosage: '10mg / 次', defaultFrequency: '每日 1 次', category: '消化系统' },
    { name: '氨氯地平片', aliases: ['络活喜'], pinyin: 'anludipingpian', initials: 'aldp', defaultDosage: '5mg / 次', defaultFrequency: '每日 1 次，晨服', category: '心血管' },
    { name: '缬沙坦胶囊', aliases: ['代文'], pinyin: 'xieshatanjiaonang', initials: 'xstjn', defaultDosage: '80mg / 次', defaultFrequency: '每日 1 次', category: '心血管' },
    { name: '美托洛尔缓释片', aliases: ['倍他乐克'], pinyin: 'meituoluohuanshipian', initials: 'mtlhs', defaultDosage: '47.5mg / 次', defaultFrequency: '每日 1 次', category: '心血管' },
    { name: '硝苯地平控释片', aliases: ['拜新同'], pinyin: 'xiaobendipingkongshipian', initials: 'xbdpks', defaultDosage: '30mg / 次', defaultFrequency: '每日 1 次', category: '心血管' },
    { name: '阿司匹林肠溶片', aliases: ['拜阿司匹灵'], pinyin: 'asipilin', initials: 'aspl', defaultDosage: '100mg / 次', defaultFrequency: '每日 1 次', category: '心血管' },
    { name: '阿托伐他汀钙片', aliases: ['立普妥'], pinyin: 'atuofatatinggaipian', initials: 'atfttgp', defaultDosage: '20mg / 次', defaultFrequency: '每晚 1 次', category: '心血管' },
    { name: '辛伐他汀片', aliases: ['舒降之'], pinyin: 'xinfatatingpian', initials: 'xftt', defaultDosage: '20mg / 次', defaultFrequency: '每晚 1 次', category: '心血管' },
    { name: '硝酸甘油片', aliases: [], pinyin: 'xiaosuonganyoupian', initials: 'xsgy', defaultDosage: '0.5mg / 次', defaultFrequency: '舌下含服，必要时', category: '心血管' },
    { name: '二甲双胍片', aliases: ['格华止'], pinyin: 'erjiashuangguaipian', initials: 'ejsgp', defaultDosage: '0.5g / 次', defaultFrequency: '每日 2 次，随餐', category: '内分泌' },
    { name: '阿卡波糖片', aliases: ['拜唐苹'], pinyin: 'akabotangpian', initials: 'akbt', defaultDosage: '50mg / 次', defaultFrequency: '每日 3 次，随餐', category: '内分泌' },
    { name: '格列美脲片', aliases: ['亚莫利'], pinyin: 'geliemeiniaopian', initials: 'glmn', defaultDosage: '2mg / 次', defaultFrequency: '每日 1 次，早餐前', category: '内分泌' },
    { name: '西格列汀片', aliases: ['捷诺维'], pinyin: 'xigelietingpian', initials: 'xglt', defaultDosage: '100mg / 次', defaultFrequency: '每日 1 次', category: '内分泌' },
    { name: '左甲状腺素钠片', aliases: ['优甲乐'], pinyin: 'zuojiazhuangxiansunapian', initials: 'zjzxsnp', defaultDosage: '50μg / 次', defaultFrequency: '每日 1 次，空腹', category: '内分泌' },
    { name: '氯雷他定片', aliases: ['开瑞坦'], pinyin: 'lvuleitadingpian', initials: 'lvltd', defaultDosage: '10mg / 次', defaultFrequency: '每日 1 次', category: '抗过敏' },
    { name: '孟鲁司特钠片', aliases: ['顺尔宁'], pinyin: 'menglusitenapian', initials: 'mlstnp', defaultDosage: '10mg / 次', defaultFrequency: '每晚 1 次', category: '呼吸系统' },
    { name: '布地奈德福莫特罗粉吸入剂', aliases: ['信必可'], pinyin: 'budinaidefumoteluofenxiruji', initials: 'bdfmtl', defaultDosage: '1 吸 / 次', defaultFrequency: '每日 2 次', category: '呼吸系统' },
    { name: '沙丁胺醇气雾剂', aliases: ['万托林'], pinyin: 'shadinganchunqiwuji', initials: 'sdacqwj', defaultDosage: '1 喷 / 次', defaultFrequency: '必要时', category: '呼吸系统' },
    { name: '布洛芬缓释胶囊', aliases: ['芬必得'], pinyin: 'buluofennuanshijiaonang', initials: 'blfnsjn', defaultDosage: '0.3g / 次', defaultFrequency: '必要时，间隔 8 小时', category: '解热镇痛' },
    { name: '对乙酰氨基酚片', aliases: ['泰诺林'], pinyin: 'duiyixiananjifenpian', initials: 'dyxajfp', defaultDosage: '0.5g / 次', defaultFrequency: '必要时', category: '解热镇痛' },
    { name: '碳酸钙D3片', aliases: ['钙尔奇'], pinyin: 'tansuangaid3pian', initials: 'tsgd3p', defaultDosage: '1 片 / 次', defaultFrequency: '每日 1 次', category: '营养补充' },
    { name: '维生素D滴剂', aliases: [], pinyin: 'weishengsudidiji', initials: 'wsdsdj', defaultDosage: '1 粒 / 次', defaultFrequency: '每日 1 次', category: '营养补充' },
    { name: '叶酸片', aliases: [], pinyin: 'yesuanpian', initials: 'ysp', defaultDosage: '0.4mg / 次', defaultFrequency: '每日 1 次', category: '营养补充' },
    { name: '复合维生素B片', aliases: [], pinyin: 'fuheweishengsuopian', initials: 'fhwsbp', defaultDosage: '1 片 / 次', defaultFrequency: '每日 1 次', category: '营养补充' },
    { name: '氯化钾缓释片', aliases: [], pinyin: 'lvhuajiahuanshipian', initials: 'lhjhs', defaultDosage: '0.5g / 次', defaultFrequency: '每日 2 次', category: '电解质' },
    { name: '头孢克洛胶囊', aliases: ['希刻劳'], pinyin: 'toubaokeluojiaonang', initials: 'tbkljn', defaultDosage: '0.25g / 次', defaultFrequency: '每日 3 次', category: '抗感染' },
    { name: '蒲地蓝消炎口服液', aliases: [], pinyin: 'pudilanxiaoyankoufuye', initials: 'pdlxykfy', defaultDosage: '10ml / 次', defaultFrequency: '每日 3 次', category: '中成药' }
  ];

  C.data = C.data || {};
  C.data.medicineLibrary = {
    all: function () { return ITEMS.slice(); },
    size: function () { return ITEMS.length; }
  };
}(window));
