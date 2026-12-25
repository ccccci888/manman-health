/*
 * C15 AssistantController 卡皮小医生
 * 双模：设置里填了模型接口就走远端，否则走 D02 的本地问答。
 * 事实只从既有控制器取（指数、三餐、睡眠、打卡、花园），不写入任何健康键；
 * 接口配置挂在 chealth.settings.assistant 里，导出备份时会被剔除。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var HISTORY_LIMIT = 4;
  var TIMEOUT_MS = 20000;
  var remoteHistory = [];
  var activeConfig = '';

  function getConfig() {
    try {
      return C.controllers.settings.get().assistant;
    } catch (err) {
      return { baseUrl: '', apiKey: '', model: '', remoteConsent: false };
    }
  }

  function saveConfig(config) {
    var baseUrl = config.baseUrl.trim();
    var apiKey = config.apiKey.trim();
    var model = config.model.trim();
    if (baseUrl && (!endpointOf(baseUrl) || !apiKey || config.remoteConsent !== true)) {
      throw new Error('请填写 HTTPS 接口与密钥，并确认发送范围');
    }
    var settings = C.controllers.settings.save({ assistant: baseUrl
      ? { baseUrl: baseUrl, apiKey: apiKey, model: model, remoteConsent: true }
      : {} });
    reset();
    return settings.assistant;
  }

  function isRemote() {
    var config = getConfig();
    return !!(config.remoteConsent && config.apiKey && endpointOf(config.baseUrl));
  }

  function reset() { remoteHistory = []; }

  /* ---------------- 事实汇总 ---------------- */

  function safe(fn, fallback) {
    try {
      var value = fn();
      return value === null || typeof value === 'undefined' ? fallback : value;
    } catch (err) {
      return fallback;
    }
  }

  function buildFacts() {
    var today = C.utils.date.todayKey();
    var now = new Date();
    var settings = C.controllers.settings.get();
    var index = C.controllers.index.calcDaily(today);

    var diet = safe(function () { return C.controllers.diet.listByDate(today); }, []);
    var meals = { breakfast: false, lunch: false, dinner: false };
    var snack = 0;
    diet.forEach(function (log) {
      if (meals[log.mealType] === false) meals[log.mealType] = true;
      if (log.mealType === 'snack') snack += 1;
    });
    var mealCount = ['breakfast', 'lunch', 'dinner'].filter(function (key) { return meals[key]; }).length;

    var tabooUnion = safe(function () { return C.controllers.disease.tabooUnion(); }, []);
    var tabooHits = diet.filter(function (log) {
      return (log.tabooTags || []).some(function (tag) { return tabooUnion.indexOf(tag) >= 0; });
    }).length;

    function usableSleepOn(day) {
      return C.controllers.sleep.listByDate(day).filter(function (log) {
        return !C.controllers.sleep.isOutOfRange(log);
      });
    }
    var lastNight = C.utils.date.addDays(today, -1);
    var sleepLogs = safe(function () { return usableSleepOn(lastNight); }, []);
    var todaySleep = safe(function () { return usableSleepOn(today).length; }, 0);
    var sleepMinutes = sleepLogs.length
      ? sleepLogs.reduce(function (sum, log) { return sum + log.durationMinutes; }, 0) / sleepLogs.length
      : 0;
    var targetMinutes = Number(settings.sleepTargetHours) * 60;
    var diffMin = sleepLogs.length ? Math.abs(Math.round(sleepMinutes - targetMinutes)) : 0;

    var checkin = safe(function () { return C.controllers.checkin.getByDate(today); }, null);
    var items = checkin && Array.isArray(checkin.items) ? checkin.items : [];
    var takenCount = items.filter(function (item) { return item.taken; }).length;
    var activeMeds = safe(function () { return C.controllers.medicine.listActive(); }, []);

    var symptoms = safe(function () {
      return C.controllers.symptom.listByDate(today).slice().sort(function (a, b) {
        return b.severity - a.severity;
      });
    }, []);

    var garden = safe(function () { return C.controllers.garden.getView(); }, null);
    var week = safe(function () { return C.controllers.index.calcWeekly(today); }, null);

    var gaps = [];
    if (!diet.length) gaps.push('今天的饮食记录');
    else if (mealCount < 3) gaps.push((3 - mealCount) + ' 顿正餐');
    if (!sleepLogs.length) gaps.push('昨晚的睡眠');
    if (activeMeds.length && !items.length) gaps.push('今天的服药打卡');

    return {
      dateKey: today,
      dateCN: C.utils.date.formatKeyCN(today),
      weekdayCN: C.utils.date.formatCN(now),
      hour: now.getHours(),
      index: {
        total: index.total,
        levelLabel: C.controllers.index.labelOf(index.level),
        qualified: index.qualified,
        dims: {
          diet: index.dietScore,
          taboo: index.tabooScore,
          sleep: index.sleepScore,
          med: index.medicationScore
        }
      },
      streak: safe(function () { return C.controllers.index.calcStreak(today); }, 0),
      gaps: gaps,
      anyRecord: !!(diet.length || todaySleep || items.length || symptoms.length),
      meals: meals,
      mealCount: mealCount,
      snack: snack,
      dietCount: diet.length,
      tabooCount: tabooUnion.length,
      tabooHits: tabooHits,
      sleep: {
        has: sleepLogs.length > 0,
        count: sleepLogs.length,
        minutes: sleepMinutes,
        target: Number(settings.sleepTargetHours),
        diffMin: diffMin,
        short: sleepMinutes < targetMinutes
      },
      symptoms: symptoms.map(function (log) {
        return { name: log.symptomName || log.name || '不适', severity: log.severity };
      }),
      symptomMax: symptoms.length ? symptoms[0].severity : 0,
      med: {
        active: activeMeds.length,
        itemCount: items.length,
        takenCount: takenCount,
        hasCheckin: items.length > 0,
        allTaken: items.length > 0 && takenCount === items.length
      },
      garden: garden
        ? {
          plantLabel: garden.plantLabel,
          stageLabel: garden.stageLabel,
          water: garden.water,
          canWater: garden.canWater,
          remain: garden.remainingTimesToday,
          condition: garden.condition,
          statusLabel: garden.statusLabel
        }
        : null,
      week: week
        ? {
          activeDays: week.activeDays,
          avgSleepHours: week.avgSleepHours,
          avgSeverity: week.avgSeverity,
          adherenceDays: week.medicationAdherenceDays
        }
        : null
    };
  }

  /* 给远端模型的上下文：把事实压成几行，模型不必猜 */
  function factsBrief(facts) {
    var lines = [];
    lines.push('日期：' + facts.dateCN);
    lines.push('今日指数：' + facts.index.total + ' 分（' + facts.index.levelLabel + '，85 分达标）');
    lines.push('四维：饮食规律 ' + facts.index.dims.diet + '/25，忌口 ' + facts.index.dims.taboo +
      '/25，睡眠 ' + facts.index.dims.sleep + '/25，服药 ' + facts.index.dims.med + '/25');
    lines.push('连续达标：' + facts.streak + ' 天');
    lines.push('三餐：早' + (facts.meals.breakfast ? '有' : '无') + ' 午' + (facts.meals.lunch ? '有' : '无') +
      ' 晚' + (facts.meals.dinner ? '有' : '无') + '，饮食记录 ' + facts.dietCount + ' 条，' +
      '碰到忌口 ' + facts.tabooHits + ' 条（共 ' + facts.tabooCount + ' 个忌口标签）');
    lines.push(facts.sleep.has
      ? '昨夜睡眠：' + Math.round(facts.sleep.minutes) + ' 分钟，目标 ' + facts.sleep.target * 60 +
        ' 分钟，差 ' + facts.sleep.diffMin + ' 分钟'
      : '昨夜睡眠：没有记录');
    lines.push(facts.symptoms.length
      ? '症状：' + facts.symptoms.map(function (s) { return s.name + ' ' + s.severity + ' 分'; }).join('、')
      : '症状：今天没有记录');
    lines.push('用药：在服 ' + facts.med.active + ' 种，今日打卡 ' + facts.med.takenCount + '/' +
      facts.med.itemCount + ' 项');
    if (facts.garden) {
      lines.push('花园：' + facts.garden.plantLabel + '，' + facts.garden.stageLabel + '，水分 ' +
        facts.garden.water + '，状态 ' + facts.garden.statusLabel);
    }
    return lines.join('\n');
  }

  var SYSTEM_RULE =
    '你是「卡皮小医生」，一个陪着用户做日常健康记录的助手。用户有慢性病，正在记录症状、饮食、睡眠和服药。\n' +
    '语气温和、简短、具体，像熟人说话；不要自称 AI，不要客套开场，不要反问「还需要什么帮助」。\n' +
    '规则：\n' +
    '1. 只依据下面给出的数据回答，数据里没有的不要编；没记录就直说还没记。\n' +
    '2. 不做诊断，不给具体剂量，不替代医生。症状加重、持续不缓解、胸痛、呼吸困难、意识改变时，明确建议尽快就医或拨 120。\n' +
    '3. 每次回答不超过 120 字，最多 3 句话；要分点最多 3 条。\n' +
    '4. 用户问与健康无关的事，简短回答后把话题带回记录。\n\n' +
    '用户的记录摘要：\n';

  /* ---------------- 远端 ---------------- */

  function endpointOf(baseUrl) {
    if (!baseUrl || baseUrl.length > 300) return '';
    try {
      var url = new URL(baseUrl);
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return '';
      var path = url.pathname.replace(/\/+$/, '');
      url.pathname = /\/chat\/completions$/.test(path) ? path : path + '/chat/completions';
      return url.href;
    } catch (err) {
      return '';
    }
  }

  function remoteAsk(text, facts, config, endpoint, session) {
    var aborter = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timer = aborter
      ? global.setTimeout(function () { aborter.abort(); }, TIMEOUT_MS)
      : null;

    var messages = [{ role: 'system', content: SYSTEM_RULE + factsBrief(facts) }];
    messages = messages.concat(session.slice(-HISTORY_LIMIT), [{ role: 'user', content: text }]);

    function done() {
      if (timer) global.clearTimeout(timer);
    }

    return global
      .fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + config.apiKey
        },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: messages,
          temperature: 0.6,
          max_tokens: 500
        }),
        signal: aborter ? aborter.signal : undefined
      })
      .then(function (response) {
        if (!response.ok) throw new Error('接口返回 ' + response.status);
        return response.json();
      })
      .then(function (data) {
        done();
        var content = data && data.choices && data.choices[0] && data.choices[0].message
          ? String(data.choices[0].message.content || '').trim()
          : '';
        if (!content) throw new Error('接口没有返回内容');
        return content;
      })
      .catch(function (err) {
        done();
        throw err;
      });
  }

  /* ---------------- 对外 ---------------- */

  function ask(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!clean) return Promise.resolve({ text: '', source: 'none' });

    var facts = buildFacts();
    var config = getConfig();
    var endpoint = config.remoteConsent && config.apiKey ? endpointOf(config.baseUrl) : '';
    var configKey = endpoint ? JSON.stringify(config) : '';
    if (configKey !== activeConfig) {
      reset();
      activeConfig = configKey;
    }
    if (!endpoint) return Promise.resolve({ text: C.data.assistant.reply(clean, facts), source: 'local' });

    var session = remoteHistory;
    return remoteAsk(clean, facts, config, endpoint, session)
      .then(function (answer) {
        session.push({ role: 'user', content: clean }, { role: 'assistant', content: answer });
        if (session.length > HISTORY_LIMIT) session.splice(0, session.length - HISTORY_LIMIT);
        return { text: answer, source: 'remote' };
      })
      .catch(function (err) {
        var fallback = C.data.assistant.reply(clean, facts);
        return {
          text: fallback,
          source: 'fallback',
          error: (err && err.message) || '接口没有响应'
        };
      });
  }

  function opening() {
    return C.data.assistant.reply('你好', buildFacts());
  }

  function startupTips() {
    return C.data.assistant.starters;
  }

  C.controllers = C.controllers || {};
  C.controllers.assistant = {
    ask: ask,
    facts: buildFacts,
    factsBrief: factsBrief,
    opening: opening,
    starters: startupTips,
    reset: reset,
    endpointOf: endpointOf,
    getConfig: getConfig,
    saveConfig: saveConfig,
    isRemote: isRemote
  };
}(window));
