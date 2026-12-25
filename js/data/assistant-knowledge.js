/*
 * D02 小医生本地问答
 * 关键词命中计分选意图，回答由当天事实拼出来：数据里没有的不编，
 * 也不做诊断。远端模型不可用或没配置时，这里是唯一出口。
 * 只读 facts，不碰存储、不碰 DOM。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  C.data = C.data || {};

  function trim(n) {
    return String(Math.round(Number(n) * 10) / 10).replace(/\.0$/, '');
  }

  function hhmm(minutes) {
    var m = Math.max(0, Math.round(minutes));
    var h = Math.floor(m / 60);
    var rest = m % 60;
    if (!h) return rest + ' 分钟';
    return rest ? h + ' 小时 ' + rest + ' 分' : h + ' 小时';
  }

  function meLabel(meal) {
    return { breakfast: '早饭', lunch: '午饭', dinner: '晚饭', snack: '加餐' }[meal] || meal;
  }

  function greet(f) {
    var part = f.hour < 11 ? '早上好' : f.hour < 14 ? '中午好' : f.hour < 19 ? '下午好' : '晚上好';
    if (!f.anyRecord) return part + '。今天还没有记录，想先记哪一笔都可以。';
    var tail = f.gaps.length
      ? '今天指数 ' + f.index.total + ' 分，还差' + f.gaps[0] + '。'
      : '今天指数 ' + f.index.total + ' 分，四项都齐了。';
    return part + '。' + tail;
  }

  function overview(f) {
    if (!f.anyRecord) {
      if (f.sleep.has) return '今天还没有记录。昨晚睡了 ' + hhmm(f.sleep.minutes) + '，今天可以从记一顿饭开始。';
      return '今天还没有记录。先从一顿饭或者昨晚的睡眠开始，记一条我就能算出指数了。';
    }
    var text = '今天 ' + f.index.total + ' 分，' + f.index.levelLabel + '。';
    if (f.index.qualified) {
      text += '四项都齐了。';
    } else if (f.gaps.length) {
      text += '还差' + f.gaps.slice(0, 2).join('、') + '。';
    }
    if (f.streak > 1) text += '已经连续达标 ' + f.streak + ' 天。';
    return text;
  }

  function sleep(f) {
    if (!f.sleep.has) {
      return '还没记睡眠。记下昨晚的入睡和起床时间，就能和 ' +
        trim(f.sleep.target) + ' 小时的目标比较。';
    }
    var text = (f.sleep.count > 1 ? '昨晚记了 ' + f.sleep.count + ' 段，平均 ' : '昨晚睡了 ') +
      hhmm(f.sleep.minutes) + '，目标 ' + trim(f.sleep.target) + ' 小时。';
    if (!f.sleep.diffMin) text += '正好。';
    else if (f.sleep.diffMin <= 30) text += '差 ' + f.sleep.diffMin + ' 分钟，基本齐。';
    else if (f.sleep.diffMin <= 60) text += '差了快一小时。';
    else text += f.sleep.short ? '差得有点多，今晚试着提前半小时躺下。' : '睡得比平时长，留意是不是白天太累。';
    return text;
  }

  function med(f) {
    if (!f.med.active) {
      return '药品台账还是空的。先在「药品台账」里加上在吃的药，我才好每天提醒你打卡。';
    }
    if (f.med.hasCheckin) {
      if (f.med.allTaken) return '今天的 ' + f.med.itemCount + ' 项药都打上卡了。';
      return '今天 ' + f.med.itemCount + ' 项里打了 ' + f.med.takenCount + ' 项，还剩 ' +
        (f.med.itemCount - f.med.takenCount) + ' 项。';
    }
    return '台账里有 ' + f.med.active + ' 种在吃的药，今天还没打卡。首页那张卡片点一下就能勾。';
  }

  function symptom(f) {
    if (!f.symptoms.length) {
      return '今天还没有症状记录。有不舒服随时记一条，严重程度按 1 到 10 分估一下就行。';
    }
    var first = f.symptoms[0];
    var text = '今天记了 ' + f.symptoms.length + ' 条，' + first.name + ' ' + first.severity + ' 分。';
    if (f.symptomMax >= 7) {
      text += '到了 7 分以上，如果持续不缓解或者还在加重，尽快去医院看看，别硬扛。';
    } else if (f.symptomMax >= 4) {
      text += '中等程度，先休息观察，连着记几天能看出规律。';
    } else {
      text += '程度不重，继续观察就好。';
    }
    return text;
  }

  function diet(f) {
    if (!f.dietCount) {
      return '今天还没记饮食。吃了什么随手记一条，「饮食规律」这一项才开始计分。';
    }
    var eaten = ['breakfast', 'lunch', 'dinner'].filter(function (key) { return f.meals[key]; });
    var text = '今天记了 ' + f.dietCount + ' 条';
    if (eaten.length) text += '，' + eaten.map(meLabel).join('、') + '有了';
    text += '。';
    if (f.med.tabooCount && f.tabooHits) {
      text += '有 ' + f.tabooHits + ' 条碰到了忌口标签，下次点餐前先看一眼。';
    } else if (f.tabooCount && !f.tabooHits) {
      text += '都没碰到忌口标签，挺好。';
    }
    return text;
  }

  function garden(f) {
    if (!f.garden) return '花园这会儿没读出来，回首页看一眼就好。';
    var text = f.garden.plantLabel + '现在在' + f.garden.stageLabel + '，水分 ' + f.garden.water + '。';
    if (f.garden.condition === 'sick' || f.garden.condition === 'wilted') {
      text += '它' + f.garden.statusLabel + '，连着照顾几天能缓过来。';
    } else if (f.garden.water < 40) {
      text += '有点渴了，去首页浇一次。';
    } else if (f.garden.canWater) {
      text += '今天还能浇 ' + f.garden.remain + ' 次。';
    } else {
      text += '今天的水浇够了。';
    }
    return text;
  }

  function advice(f) {
    var weakest = null;
    var dims = [
      { key: 'diet', score: f.index.dims.diet },
      { key: 'taboo', score: f.index.dims.taboo },
      { key: 'sleep', score: f.index.dims.sleep },
      { key: 'med', score: f.index.dims.med }
    ];
    dims.forEach(function (item) {
      if (!weakest || item.score < weakest.score) weakest = item;
    });
    if (!weakest || weakest.score >= 25) {
      return '今天四项都拿满了，没什么要改的，按现在的节奏过就行。';
    }
    var tips = {
      diet: '三餐尽量固定时间吃，量少也算数，先把「规律」这一项稳住。',
      taboo: '点餐前先扫一眼忌口标签，碰到一次就少 15 分。',
      sleep: '先把入睡时间固定下来，比强行睡够几小时更容易做到。',
      med: '把药放在刷牙杯旁边，刷完牙顺手在首页打一次卡。'
    };
    return tips[weakest.key] || '挑一项最容易做到的，先动这一项。';
  }

  function diagnose() {
    return '这个我不能替你判断。记录能帮医生看趋势，诊断要靠面诊和检查。' +
      '如果症状突然加重、胸痛、喘不上气或者意识不清，别等，直接去医院或拨 120。';
  }

  function who() {
    return '我是卡皮小医生，可以帮你回看今日指数、昨夜睡眠、三餐、服药打卡和花园。' +
      '不联网也能用；在右上角设置里填了模型接口，回答会更灵活。';
  }

  function record() {
    return '症状在「症状日志」，吃在「饮食记录」，睡在「睡眠记录」，药在「药品台账」，' +
      '打卡在首页那张卡片上。底部中间的加号也能直接记。';
  }

  function thanks() {
    return '不用谢。有变化随时记一条，比事后回忆准得多。';
  }

  function bye() {
    return '好，去忙吧。今天的记录我帮你留着。';
  }

  function fallback() {
    return '这句我还没学会。可以问我：今天怎么样、睡得够不够、药吃了没、花园该浇水吗。';
  }

  /*
   * 顺序即优先级：同分时排在前面的胜出。
   * 「严不严重」这类要先撞上 diagnose，不能被 symptom 抢走。
   */
  var INTENTS = [
    { id: 'diagnose', words: ['诊断', '严不严重', '要紧吗', '什么病', '是不是病', '严重吗', '用不用去医院', '要不要去医院'], reply: diagnose },
    { id: 'who', words: ['你是谁', '你能做什么', '会什么', '能干嘛', '介绍一下', '你是什麼'], reply: who },
    { id: 'record', words: ['怎么记', '在哪记', '哪里记', '如何记录', '怎么记录', '在哪写'], reply: record },
    { id: 'sleep', words: ['睡', '睡得', '昨晚睡', '昨夜睡', '失眠', '熬夜', '几点睡', '入睡', '做梦', '早醒'], reply: sleep },
    { id: 'med', words: ['吃药', '药', '打卡', '服药', '漏了', '忘吃', '剂量'], reply: med },
    { id: 'symptom', words: ['不舒服', '难受', '疼', '痛', '头晕', '恶心', '症状', '发烧', '咳嗽', '乏力'], reply: symptom },
    { id: 'diet', words: ['吃', '饮食', '早饭', '午饭', '晚饭', '忌口', '胃口', '三餐'], reply: diet },
    { id: 'garden', words: ['花', '植物', '浇水', '花园', '水滴', '长成', '养'], reply: garden },
    { id: 'advice', words: ['怎么办', '建议', '改善', '怎么才能', '有什么办法', '注意什么', '怎么调整'], reply: advice },
    /* 「今天」是时间词不是话题：单独出现时交给兜底，别把「今天吃了什么」抢成总览 */
    { id: 'overview', words: ['怎么样', '情况', '状态', '指数', '得分', '分数', '达标', '总体', '今日如何'], reply: overview },
    { id: 'thanks', words: ['谢谢', '感谢', '辛苦'], reply: thanks },
    { id: 'bye', words: ['再见', '拜拜', '晚安', '先这样'], reply: bye },
    { id: 'greet', words: ['你好', '在吗', '嗨', 'hello', 'hi', '早上好', '晚上好'], reply: greet }
  ];

  function match(text) {
    var source = String(text || '').toLowerCase();
    var best = null;
    var bestScore = 0;
    INTENTS.forEach(function (intent) {
      var hits = 0;
      var longest = 0;
      intent.words.forEach(function (word) {
        if (source.indexOf(word.toLowerCase()) >= 0) {
          hits += 1;
          longest = Math.max(longest, word.length);
        }
      });
      if (!hits) return;
      /* 命中词越长越可信：「失眠」比「睡」更能说明问题 */
      var score = hits * 10 + longest;
      if (score > bestScore) {
        bestScore = score;
        best = intent;
      }
    });
    return best;
  }

  function reply(text, facts) {
    var intent = match(text);
    if (!intent) return fallback(facts);
    try {
      return intent.reply(facts);
    } catch (err) {
      return fallback(facts);
    }
  }

  C.data.assistant = {
    reply: reply,
    match: function (text) {
      var intent = match(text);
      return intent ? intent.id : null;
    },
    starters: [
      '今天怎么样',
      '睡得够不够',
      '药吃了没',
      '花园该浇水吗'
    ]
  };
}(window));
