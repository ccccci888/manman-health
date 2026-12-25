/*
 * B02 首页视图
 * 左侧是指数与花园，右侧是打卡与今日概览，下方是本周指标与九个快捷入口。
 * 进入页面就做一次「结算 + 领水滴 + 指数奖励」，所以页面上的数字永远和存储一致。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var K = C.constants.STORAGE_KEYS;

  C.views = C.views || {};

  C.views.home = function (root) {
    /* 打卡草稿：重绘后仍然保留，避免勾选一半被刷新掉 */
    var draft = { date: null, map: {} };

    render();

    function render() {
      var today = date.todayKey();

      /* 顺序照设计 2.3：先结算花园，再算指数，最后结算指数水滴 */
      var garden = C.controllers.garden.onHomeEnter(today);
      var index = C.controllers.index.calcDaily(today);
      var indexGranted = C.controllers.garden.grantForIndex(index, today);
      if (indexGranted) garden = C.controllers.garden.getView(today);

      var weekly = C.controllers.index.calcWeekly(today);
      var streak = C.controllers.index.calcStreak(today);
      var todayData = readToday(today);
      var meds = C.controllers.medicine.listActive();

      dom.clear(root);
      var page = dom.el('div', { class: 'home' });
      page.appendChild(hero(today, todayData, streak));
      page.appendChild(
        dom.el('div', { class: 'home__primary' }, [indexCard(index, todayData), gardenCard(garden)])
      );
      page.appendChild(
        dom.el('div', { class: 'home__secondary' }, [checkinCard(today, meds), overviewCard(todayData)])
      );
      page.appendChild(weekCard(weekly));
      page.appendChild(quickCard(today));

      root.appendChild(page);
    }

    /* —— 首屏问候 —— */
    function hero(today, data, streak) {
      var line;
      if (!data.records) line = '今天还没有记录。从一件小事开始就好，不必一次写完整。';
      else line = '今天已经留下 ' + data.records + ' 条记录，健康指数 ' + data.index.total + ' 分（' +
        C.controllers.index.labelOf(data.index.level) + '）。';

      return dom.el('section', { class: 'home__hero' }, [
        dom.el('div', { class: 'home__hero-text' }, [
          dom.el('div', { class: 'home__eyebrow', text: date.formatCN(new Date()).toUpperCase() }),
          dom.el('h1', { text: date.greeting() + '，今天也慢慢来。' }),
          dom.el('p', { text: line })
        ]),
        dom.el('div', { class: 'home__hero-side' }, [
          /* 陪伴形象：只传达「有人在陪你」，不做任何诊断口吻的文案 */
          dom.el('img', {
            class: 'home__mascot',
            src: 'assets/mascot/capybara-doctor.webp',
            alt: '卡皮巴拉医生，这个应用的陪伴形象',
            width: '150',
            height: '173',
            decoding: 'async'
          }),
          streak > 0
            ? dom.el('span', { class: 'home__hero-note', text: '已连续达标 ' + streak + ' 天' })
            : null
        ])
      ]);
    }

    /* —— 健康指数 —— */
    function indexCard(result, data) {
      var ring = dom.el('div', {
        class: 'score-ring score-ring--' + result.level,
        role: 'img',
        'aria-label': '今日健康指数 ' + result.total + ' 分，' + C.controllers.index.labelOf(result.level)
      });
      var radius = 52;
      var circumference = 2 * Math.PI * radius;
      var offset = circumference * (1 - result.total / 100);
      var svg = dom.svg('', '0 0 120 120', '');
      var track = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      track.setAttribute('class', 'score-ring__track');
      track.setAttribute('cx', '60');
      track.setAttribute('cy', '60');
      track.setAttribute('r', String(radius));
      var value = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      value.setAttribute('class', 'score-ring__value');
      value.setAttribute('cx', '60');
      value.setAttribute('cy', '60');
      value.setAttribute('r', String(radius));
      value.setAttribute('stroke-dasharray', circumference.toFixed(2));
      value.setAttribute('stroke-dashoffset', offset.toFixed(2));
      svg.appendChild(track);
      svg.appendChild(value);
      ring.appendChild(svg);
      ring.appendChild(
        dom.el('div', { class: 'score-ring__center' }, [
          dom.el('strong', { class: 'score-ring__number', text: String(result.total) }),
          dom.el('span', { class: 'score-ring__caption', text: C.controllers.index.labelOf(result.level) + ' · 满分 100' })
        ])
      );

      var dims = dom.el('div', { class: 'home__dimensions' });
      [
        ['饮食规律', result.dietScore],
        ['忌口遵守', result.tabooScore],
        ['睡眠充足', result.sleepScore],
        ['按时服药', result.medicationScore]
      ].forEach(function (item) {
        dims.appendChild(dimension(item[0], item[1]));
      });

      var note = dom.el('p', {
        class: 'home__index-note',
        text: C.controllers.index.hintOf(result.level) + '。' +
          (data.records
            ? '四个维度各 25 分；睡眠按入睡日归属，昨夜那一觉算在昨天。'
            : '记录一条之后，分数才会开始变化。')
      });

      var card = dom.el('section', { class: 'home__index home__card glass glass--card' }, [
        dom.el('div', { class: 'home__card-head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'home__card-title', text: '今日健康指数' }),
            dom.el('span', { class: 'home__card-subtitle', text: '只帮助你回看生活，不做医学诊断' })
          ]),
          dom.el('span', { class: 'home__quiet-label', text: C.controllers.index.labelOf(result.level) })
        ]),
        dom.el('div', { class: 'home__index-layout' }, [ring, dims]),
        note
      ]);

      /* 一个记录都没有时，先给一个可执行的动作，而不是空白环 */
      if (!data.records && !data.hasMeds) {
        card.appendChild(
          dom.el('div', { class: 'home__quick' }, [
            dom.el('a', { class: 'btn btn--primary btn--small', href: '#/disease', text: '添加第一份慢病档案' }),
            dom.el('a', { class: 'btn btn--ghost btn--small', href: '#/symptom', text: '先记一条症状' })
          ])
        );
      }

      return card;
    }

    function dimension(label, score) {
      var bar = dom.el('div', { class: 'dimension__bar', style: 'width:' + (score / 25) * 100 + '%' });
      return dom.el('div', { class: 'dimension' }, [
        dom.el('div', { class: 'dimension__head' }, [
          dom.el('span', { text: label }),
          dom.el('span', { text: score + ' / 25' })
        ]),
        dom.el('div', { class: 'dimension__track' }, [bar])
      ]);
    }

    /* —— 健康花园 —— */
    function gardenCard(view) {
      var waterClass = view.water >= 60 ? '' : view.water >= 30 ? ' water-bar__fill--low' : ' water-bar__fill--empty';
      var waterBar = dom.el('div', { class: 'water-bar' }, [
        dom.el('div', {
          class: 'water-bar__track',
          role: 'progressbar',
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          'aria-valuenow': String(view.water),
          'aria-label': '土壤水分'
        }, [
          dom.el('div', { class: 'water-bar__fill' + waterClass, style: 'width:' + view.water + '%' })
        ]),
        dom.el('span', { class: 'water-bar__value', text: '水分 ' + view.water + ' / 100' })
      ]);

      var stats = dom.el('div', { class: 'home__garden-stats' }, [
        stat(
          '成长值',
          String(view.growthPoints),
          view.growthToNext === null ? view.doneLabel : '还差 ' + Math.max(0, view.growthToNext - view.growthPoints)
        ),
        stat('可用水滴', String(view.walletBalance), '上限 ' + view.walletMax),
        stat('连续浇水', view.waterStreak ? view.waterStreak + ' 天' : '—', '今日 ' + view.waterCountToday + ' / 3 次')
      ]);

      var water = dom.el('button', {
        class: 'btn btn--secondary home__water',
        type: 'button',
        disabled: view.canWater ? null : 'disabled',
        title: view.canWater ? '浇水：水分 +30，成长值 +8，消耗 1 滴' : view.blockReason
      }, [
        dom.icon('i-drop'),
        dom.el('span', {
          text: view.canWater
            ? '浇一点水 · 还剩 ' + view.remainingTimesToday + ' 次'
            : view.walletBalance <= 0 ? '水滴不够了' : '今天已经浇满 3 次'
        })
      ]);
      water.addEventListener('click', onWater);

      return dom.el('section', { class: 'home__card home__garden glass glass--card' }, [
        dom.el('div', { class: 'home__card-head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'home__card-title', text: '我的健康花园' }),
            dom.el('span', {
              class: 'home__card-subtitle',
              text: view.plantLabel + ' · ' + view.stageLabel + (view.growthToNext === null ? '' : '，还差 ' + Math.max(0, view.growthToNext - view.growthPoints) + ' 到下一阶段')
            })
          ]),
          dom.el('span', {
            class: 'garden-status garden-status--' + view.condition,
            text: view.statusLabel
          })
        ]),
        C.views.plantScene(view),
        dom.el('p', { class: 'garden-verdict' }, [
          dom.el('span', { class: 'garden-verdict__text', text: view.statusHint })
        ]),
        waterBar,
        stats,
        water,
        dom.el('p', { class: 'home__water-hint', text: view.blockReason || hintFor(view) })
      ]);
    }

    function hintFor(view) {
      if (view.condition === 'healthy') return '水分保持在 60 以上，并且 3 天内有记录，就会一直是健康状态。';
      if (view.condition === 'thirsty') return '浇一次水会加 30 点水分，也会让成长值 +8。';
      if (view.condition === 'sick') return '连续 3 天没有记录会生病；补一条记录并浇一次水就能恢复。';
      return '连续 3 天各浇一次水，且最后浇水那天有记录，就能从枯萎恢复。';
    }

    function stat(label, value, extra) {
      var node = dom.el('div', { class: 'garden-stat' }, [
        dom.el('span', { text: label }),
        dom.el('strong', { text: value })
      ]);
      if (extra) node.appendChild(dom.el('em', { class: 'garden-stat__note', text: extra }));
      return node;
    }

    function onWater() {
      try {
        var next = C.controllers.garden.water(date.todayKey());
        C.ui.toast(
          next.plantLabel + '喝到了水：水分 +30，成长值 +8，' +
          '还剩 ' + next.remainingTimesToday + ' 次浇水机会。'
        );
        render();
      } catch (err) {
        C.ui.toast(err.message || '这次浇水没有成功', { danger: true });
      }
    }

    /* —— 今日打卡 —— */
    function checkinCard(today, meds) {
      var card = dom.el('section', { class: 'home__checkin home__card glass glass--card' });
      card.appendChild(
        dom.el('div', { class: 'home__card-head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'home__card-title', text: '今日用药打卡' }),
            dom.el('span', {
              class: 'home__card-subtitle',
              text: meds.length ? '勾选后记得保存' : ''
            })
          ]),
          dom.el('span', { class: 'home__quiet-label', text: date.formatKeyCN(today) })
        ])
      );

      if (!meds.length) {
        /* 空状态：给一张可行动的卡，而不是两行小字悬在一张大卡中间 */
        card.appendChild(
          dom.el('div', { class: 'empty-state empty-state--inline' }, [
            dom.el('span', { class: 'empty-state__badge', 'aria-hidden': 'true' }, [dom.icon('i-pill')]),
            dom.el('p', { class: 'empty-state__desc', text: '还没有添加药品。' }),
            dom.el('a', { class: 'btn btn--secondary btn--small', href: '#/medicine', text: '去添加药品' })
          ])
        );
        return card;
      }

      var map = draftFor(today, meds);
      var list = dom.el('div', { class: 'check-list' });
      meds.forEach(function (medicine) {
        list.appendChild(checkRow(medicine, map));
      });

      var counter = dom.el('span', { class: 'home__checkin-count' });
      var save = dom.el('button', { class: 'btn btn--primary btn--small', type: 'button', text: '保存打卡' });

      function sync() {
        var taken = meds.filter(function (medicine) { return map[medicine.id]; }).length;
        counter.textContent = '已完成 ' + taken + ' / ' + meds.length;
      }

      list.addEventListener('change', function (event) {
        var input = event.target.closest('[data-checkin]');
        if (!input) return;
        map[input.getAttribute('data-checkin')] = input.checked;
        sync();
      });

      save.addEventListener('click', function () {
        var result = C.controllers.checkin.save(today, meds, map);
        if (!result.valid) {
          C.ui.toast('打卡没有保存成功：' + Object.keys(result.errors).map(function (key) {
            return result.errors[key];
          })[0], { danger: true });
          return;
        }
        var granted = C.controllers.garden.onCheckinDone(today);
        C.ui.toast(granted ? '打卡已保存，获得 1 滴小水滴' : '今天的打卡已更新');
        render();
      });

      sync();
      card.appendChild(list);
      card.appendChild(dom.el('div', { class: 'home__checkin-footer' }, [counter, save]));
      return card;
    }

    function draftFor(today, meds) {
      if (draft.date !== today) {
        draft.date = today;
        draft.map = {};
        var record = C.controllers.checkin.getByDate(today);
        var items = record && Array.isArray(record.items) ? record.items : [];
        meds.forEach(function (medicine) {
          var hit = items.filter(function (item) { return item.medicineId === medicine.id; })[0];
          draft.map[medicine.id] = !!(hit && hit.taken);
        });
      }
      return draft.map;
    }

    function checkRow(medicine, map) {
      var input = dom.el('input', {
        type: 'checkbox',
        'data-checkin': medicine.id,
        'aria-label': '今天是否服用了' + medicine.name
      });
      input.checked = !!map[medicine.id];
      var control = dom.el('span', { class: 'check-item__control' }, [
        input,
        dom.el('span', { class: 'check-item__box' }, [dom.icon('i-check')])
      ]);
      return dom.el('label', { class: 'check-item' }, [
        control,
        dom.el('span', { class: 'check-item__body' }, [
          dom.el('span', { class: 'check-item__title', text: medicine.name + ' · ' + medicine.dosage }),
          dom.el('span', { class: 'check-item__meta', text: medicine.frequency || '按医嘱服用' })
        ])
      ]);
    }

    /* —— 今日概览 —— */
    function overviewCard(data) {
      var rows = dom.el('div', { class: 'today-list' }, [
        todayRow('i-moon', '昨夜睡眠', data.sleepText),
        todayRow('i-bowl', '今日饮食', data.dietText),
        todayRow('i-heart', '症状感受', data.symptomText)
      ]);

      return dom.el('section', { class: 'home__card glass glass--card' }, [
        dom.el('div', { class: 'home__card-head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'home__card-title', text: '今日概览' }),
            dom.el('span', {
              class: 'home__card-subtitle',
              text: data.records ? '已经记下 ' + data.records + ' 条，想到就补一条也很好' : '三件小事，都还空着'
            })
          ])
        ]),
        rows,
        dom.el('div', { class: 'home__quick' }, [
          dom.el('a', { class: 'btn btn--ghost btn--small', href: '#/symptom', text: '记症状' }),
          dom.el('a', { class: 'btn btn--ghost btn--small', href: '#/diet', text: '记饮食' }),
          dom.el('a', { class: 'btn btn--ghost btn--small', href: '#/sleep', text: '记睡眠' })
        ])
      ]);
    }

    function todayRow(icon, label, value) {
      return dom.el('div', { class: 'today-item' }, [
        dom.el('span', { class: 'today-item__icon' }, [dom.icon(icon)]),
        dom.el('span', { class: 'today-item__body' }, [
          dom.el('span', { class: 'today-item__label', text: label }),
          dom.el('span', { class: 'today-item__value', text: value })
        ])
      ]);
    }

    /* —— 本周指标 —— */
    function weekCard(weekly) {
      return dom.el('section', { class: 'home__card home__week glass glass--card' }, [
        dom.el('div', { class: 'home__card-head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'home__card-title', text: '这一周，慢慢变好' }),
            dom.el('span', {
              class: 'home__card-subtitle',
              text: date.formatKeyCN(weekly.start) + ' – ' + date.formatKeyCN(weekly.end)
            })
          ]),
          dom.el('span', { class: 'home__quiet-label', text: '本周小结' })
        ]),
        dom.el('div', { class: 'home__week-grid' }, [
          weekStat('认真记录', String(weekly.activeDays), '/ 7 天'),
          weekStat('平均睡眠', weekly.avgSleepHours === null ? '—' : weekly.avgSleepHours.toFixed(1), weekly.avgSleepHours === null ? '' : 'h'),
          weekStat('平均不适', weekly.avgSeverity === null ? '—' : weekly.avgSeverity.toFixed(1), weekly.avgSeverity === null ? '' : '分'),
          weekStat(
            '服药依从',
            weekly.medicationAdherenceDays === null ? '—' : String(weekly.medicationAdherenceDays),
            weekly.medicationAdherenceDays === null ? '无服药任务' : '天'
          )
        ])
      ]);
    }

    function weekStat(label, value, extra) {
      var strong = dom.el('strong', { text: value });
      if (extra) strong.appendChild(dom.el('small', { text: extra }));
      return dom.el('div', { class: 'week-stat' }, [dom.el('span', { text: label }), strong]);
    }

    /* —— 九个快捷入口 —— */
    function quickCard(today) {
      var grid = dom.el('div', { class: 'home__quick-grid' });
      C.constants.ROUTES.forEach(function (route) {
        grid.appendChild(
          dom.el('a', {
            class: 'quick-tile' + (route.key === 'home' ? ' quick-tile--current' : ''),
            href: '#/' + route.key,
            'aria-current': route.key === 'home' ? 'page' : null
          }, [
            dom.icon(route.icon, 'quick-tile__icon'),
            dom.el('span', { text: route.title })
          ])
        );
      });

      return dom.el('section', { class: 'app-card glass glass--card' }, [
        dom.el('div', { class: 'app-card__head' }, [
          dom.el('div', {}, [
            dom.el('h3', { class: 'app-card__title', text: '快捷入口' }),
            dom.el('span', { class: 'app-card__sub', text: '' })
          ])
        ]),
        grid
      ]);
    }

    function readToday(key) {
      var symptom = C.controllers.symptom.listByDate(key);
      var diet = C.controllers.diet.listByDate(key);
      var sleep = C.controllers.sleep.listByDate(key);
      /* 睡眠归属日等于入睡日（设计 4.2.4），所以「昨夜」要查昨天 */
      var lastNight = C.controllers.sleep.listByDate(date.addDays(key, -1));
      var rawSleep = sleep.length ? sleep : lastNight;
      /* 时长超限的旧记录不参与均值，但仍要在卡片上提示「待核对」 */
      var forShow = rawSleep.filter(function (log) {
        return !C.controllers.sleep.isOutOfRange(log);
      });
      var sleepPending = rawSleep.length > 0 && forShow.length === 0;
      var meals = C.controllers.diet.mainMealCount(key);
      var checkin = C.controllers.checkin.getByDate(key);
      var summary = checkin ? C.entities.checkin.summary(checkin) : null;
      var sleepText = '还没有记录';
      if (forShow.length) {
        var average = forShow.reduce(function (sum, log) { return sum + log.durationMinutes; }, 0) / forShow.length;
        sleepText = date.formatMinutes(Math.round(average)) + (forShow.length > 1 ? '（' + forShow.length + ' 条均值）' : '');
      } else if (sleepPending) {
        sleepText = '时长待核对';
      }

      return {
        symptom: symptom.length,
        diet: diet.length,
        sleep: sleep.length,
        records: symptom.length + diet.length + sleep.length,
        checkin: summary,
        hasMeds: C.controllers.medicine.listActive().length > 0,
        sleepText: sleepText,
        dietText: diet.length ? diet.length + ' 条 · ' + meals + '/3 餐' : '还没有记录',
        symptomText: symptom.length
          ? symptom.length + ' 条 · 平均 ' + (symptom.reduce(function (sum, log) { return sum + log.severity; }, 0) / symptom.length).toFixed(1) + ' 分'
          : '还没有记录',
        index: C.controllers.index.calcDaily(key)
      };
    }
  };
}(window));
