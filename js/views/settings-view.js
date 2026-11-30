/*
 * B10 设置视图（骨架阶段）
 * 这一页是真实读写：主题与目标睡眠写入 chealth.settings，导出、导入与清空操作九个键。
 * 布局沿用 css/settings.css 的卡片语言，这里只做联调需要的部分。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var LIMITS = C.constants.LIMITS;

  C.views = C.views || {};

  C.views.settings = function (root) {
    render();

    function settings() {
      return C.controllers.settings.get();
    }

    /* 三个字段都经 C14 写入，归一与枚举校验在控制器里做 */
    function save(patch) {
      return C.controllers.settings.save(patch);
    }

    function render() {
      dom.clear(root);
      var current = settings();
      var usage = C.storage.usage();

      root.appendChild(
        dom.el('div', { class: 'app-grid app-grid--aside' }, [
          dom.el('div', { class: 'app-stack' }, [
            themeCard(current),
            plantCard(current),
            targetCard(current),
            dataCard(usage)
          ]),
          dom.el('div', { class: 'app-stack' }, [summaryCard(current, usage), aboutCard()])
        ])
      );
    }

    function themeCard(current) {
      var group = dom.el('div', { class: 'segmented', role: 'group', 'aria-label': '主题' });
      C.constants.ENUMS.THEME.forEach(function (key) {
        var active = current.theme === key;
        group.appendChild(
          dom.el('button', {
            class: 'segmented__item',
            type: 'button',
            'aria-pressed': active ? 'true' : 'false',
            text: C.constants.ENUMS.THEME_LABEL[key],
            'data-theme-option': key
          })
        );
      });
      group.addEventListener('click', function (event) {
        var button = event.target.closest('[data-theme-option]');
        if (!button) return;
        var key = button.getAttribute('data-theme-option');
        if (key === settings().theme) return;
        save({ theme: key });
        C.app.applyTheme(key);
        C.ui.toast('已切换为' + C.constants.ENUMS.THEME_LABEL[key]);
        render();
      });

      return card('外观', '两套低饱和主题共用一套令牌，切换即时生效', [group], [
        dom.el('p', { class: 'app-note', text: '正文对比度都保持在 4.5:1 以上；玻璃材质在低性能设备上会退化为实心雾面。' })
      ]);
    }

    /* 植物品种：五个 48px 内联 SVG，只换形象，不动成长值、水分与枯萎次数 */
    function plantCard(current) {
      var group = dom.el('div', {
        class: 'plant-picker',
        role: 'group',
        'aria-label': '植物品种'
      });

      C.constants.ENUMS.PLANT.forEach(function (key) {
        var label = C.constants.ENUMS.PLANT_LABEL[key] || key;
        var active = current.plantType === key;
        var button = dom.el('button', {
          class: 'plant-picker__item' + (active ? ' plant-picker__item--active' : ''),
          type: 'button',
          'aria-pressed': active ? 'true' : 'false',
          'aria-label': label + (active ? '，当前品种' : ''),
          'data-plant': key
        }, [
          C.views.plantIcon ? C.views.plantIcon(key) : C.views.plantSprite(key, 'bloom', 'healthy', 'plant-picker__sprite'),
          dom.el('span', { class: 'plant-picker__label', text: label })
        ]);
        group.appendChild(button);
      });

      group.addEventListener('click', function (event) {
        var button = event.target.closest('[data-plant]');
        if (!button) return;
        var key = button.getAttribute('data-plant');
        if (key === settings().plantType) return;
        save({ plantType: key });
        C.ui.toast('花园换成了' + (C.constants.ENUMS.PLANT_LABEL[key] || key) + '，成长值保持不变');
        render();
      });

      return card('植物品种', '只改变形象，成长值、水分与枯萎次数都沿用', [group], [
        dom.el('p', { class: 'app-note', text: '品种存在 chealth.settings 里，花园实体只记生长与水分，换品种不会重置进度。' })
      ]);
    }

    function targetCard(current) {
      var value = Number(current.sleepTargetHours);
      var output = dom.el('output', { text: value.toFixed(1) + ' 小时', for: 'sleep-target' });

      var minus = dom.el('button', { class: 'btn btn--secondary btn--small', type: 'button', text: '−', 'aria-label': '减少半小时' });
      var plus = dom.el('button', { class: 'btn btn--secondary btn--small', type: 'button', text: '+', 'aria-label': '增加半小时' });

      var range = dom.el('input', {
        class: 'app-range',
        type: 'range',
        id: 'sleep-target',
        min: String(LIMITS.SLEEP_TARGET_MIN),
        max: String(LIMITS.SLEEP_TARGET_MAX),
        step: String(LIMITS.SLEEP_TARGET_STEP),
        value: String(value),
        'aria-describedby': 'sleep-target-hint'
      });

      function apply(next) {
        var clamped = Math.min(LIMITS.SLEEP_TARGET_MAX, Math.max(LIMITS.SLEEP_TARGET_MIN, Math.round(next * 2) / 2));
        range.value = String(clamped);
        output.textContent = clamped.toFixed(1) + ' 小时';
        minus.disabled = clamped <= LIMITS.SLEEP_TARGET_MIN;
        plus.disabled = clamped >= LIMITS.SLEEP_TARGET_MAX;
        return clamped;
      }

      apply(value);

      range.addEventListener('input', function () {
        apply(Number(range.value));
      });
      range.addEventListener('change', function () {
        var next = apply(Number(range.value));
        save({ sleepTargetHours: next });
        C.ui.toast('目标睡眠已改为 ' + next.toFixed(1) + ' 小时');
        render();
      });
      minus.addEventListener('click', function () {
        var next = apply(Number(range.value) - LIMITS.SLEEP_TARGET_STEP);
        save({ sleepTargetHours: next });
        render();
      });
      plus.addEventListener('click', function () {
        var next = apply(Number(range.value) + LIMITS.SLEEP_TARGET_STEP);
        save({ sleepTargetHours: next });
        render();
      });

      var row = dom.el('div', { class: 'app-field-row' }, [
        dom.el('div', { class: 'app-field-row__text' }, [
          dom.el('strong', { text: '每日目标睡眠' }),
          dom.el('span', { text: '0.5–14 小时，步长 0.5；指数睡眠维度按这个值算差距' })
        ]),
        dom.el('div', { class: 'app-stepper' }, [minus, output, plus])
      ]);

      var sliders = dom.el('div', { class: 'app-range-row' }, [
        range,
        dom.el('span', { class: 'app-range-row__scale', text: '0.5 – 14' })
      ]);

      return card('每日目标', '改动立即写入 chealth.settings', [row, sliders], [
        dom.el('p', {
          class: 'app-note',
          id: 'sleep-target-hint',
          text: '计分口径：与目标相差 1 分钟以内得 25 分，1 小时以内得 15 分，超过 1 小时得 5 分，当天没有睡眠记录得 0 分。'
        })
      ]);
    }

    function dataCard(usage) {
      var ratio = Math.min(1, usage.ratio);
      var meter = dom.el('div', { class: 'app-meter', role: 'presentation' }, [
        dom.el('div', {
          class: 'app-meter__fill' + (usage.warn ? ' app-meter__fill--warn' : ''),
          style: 'width:' + Math.max(2, ratio * 100).toFixed(1) + '%'
        })
      ]);

      var exportBtn = dom.el('button', { class: 'btn btn--secondary', type: 'button', text: '导出 JSON' });
      var importBtn = dom.el('button', { class: 'btn btn--secondary', type: 'button', text: '导入 JSON' });
      var importFile = dom.el('input', {
        type: 'file',
        accept: 'application/json,.json',
        hidden: 'hidden',
        'aria-hidden': 'true',
        tabindex: '-1'
      });
      var clearBtn = dom.el('button', { class: 'btn btn--danger', type: 'button', text: '清空本地数据' });

      exportBtn.addEventListener('click', exportAll);
      importBtn.addEventListener('click', function () { importFile.click(); });
      importFile.addEventListener('change', onFilePicked);
      clearBtn.addEventListener('click', clearAll);

      return card('数据与存储', '九个键都在本机，不上传、不埋点', [meter], [
        dom.el('p', {
          class: 'app-note',
          text: '已用 ' + C.storage.formatBytes(usage.bytes) + ' / 5 MB（' + (usage.ratio * 100).toFixed(2) + '%）。导出会下载一份可读的 JSON；导入会覆盖同名键并需二次确认；清空需要输入「删除」二次确认。'
        }),
        dom.el('p', {
          class: 'app-note',
          text: '记录存在这台设备的浏览器里：关掉浏览器、重启电脑都还在；清理浏览器数据、换浏览器或换设备就会没有。重要记录建议定期导出一份存到别处。'
        }),
        dom.el('div', { class: 'app-actions' }, [exportBtn, importBtn, clearBtn]),
        importFile
      ]);
    }

    function summaryCard(current, usage) {
      return card('当前配置', '与 chealth.settings 同步', [
        dom.el('dl', { class: 'app-kv' }, [
          kv('主题', C.constants.ENUMS.THEME_LABEL[current.theme] || current.theme),
          kv('目标睡眠', Number(current.sleepTargetHours).toFixed(1) + ' 小时'),
          kv('品种', C.controllers.settings.plantLabel(current.plantType)),
          kv('占用', C.storage.formatBytes(usage.bytes))
        ])
      ]);
    }

    function aboutCard() {
      return card('更多', '', [
        dom.el('p', { class: 'app-note', text: '版本记录、免责声明与使用说明都在关于页。' }),
        dom.el('div', { class: 'app-actions' }, [
          dom.el('a', { class: 'btn btn--ghost', href: '#/about', text: '关于本应用' })
        ])
      ]);
    }

    /*
   * 导入（设计 8.6：覆盖同名键，二次确认）
   * 三条防线：文件要能 JSON.parse、载荷要带 app === 'CHealth' 与 keys、
   * 每个键的形态要与 KEY_META.kind 一致。任何一条不过就停下并说明原因，
   * 不做「能塞进去就塞」的宽松解析。
   * 写入沿用 C.storage.write，因此 5 MB 软上限照旧生效；
   * 中途失败按逆序回滚，避免导入一半留在库里。
   */
  function onFilePicked(event) {
    var file = event.target.files && event.target.files[0];
    /* 清空 value，同一个文件可以再选一次 */
    event.target.value = '';
    if (!file) return;

    if (file.size > 12 * 1024 * 1024) {
      C.ui.toast('文件超过 12 MB，多半不是本应用的备份', { danger: true });
      return;
    }

    var reader = new FileReader();
    reader.onerror = function () {
      C.ui.toast('读不到这个文件，可能没有访问权限', { danger: true });
    };
    reader.onload = function () {
      var payload;
      try {
        payload = JSON.parse(String(reader.result));
      } catch (err) {
        C.ui.toast('不是有效的 JSON 文件', { danger: true });
        return;
      }
      applyBackup(payload, file.name);
    };
    reader.readAsText(file);
  }

  function applyBackup(payload, fileName) {
    if (!payload || typeof payload !== 'object' || payload.app !== 'CHealth' ||
        !payload.keys || typeof payload.keys !== 'object') {
      C.ui.toast('这不是「慢慢健康」导出的备份文件', { danger: true });
      return;
    }

    var plan = [];
    var skipped = [];
    C.constants.KEY_ORDER.forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(payload.keys, key)) return;
      var value = payload.keys[key];
      var meta = C.constants.KEY_META[key];
      var ok = meta.kind === 'list'
        ? Array.isArray(value)
        : (value !== null && typeof value === 'object' && !Array.isArray(value));
      if (!ok) {
        skipped.push(meta.label);
        return;
      }
      plan.push({ key: key, value: value });
    });

    if (!plan.length) {
      C.ui.toast('备份里没有可识别的数据', { danger: true });
      return;
    }

    var desc = '将写入 ' + plan.length + ' 个键，当前数据会被替换。';
    if (skipped.length) desc += '格式不符已跳过：' + skipped.join('、') + '。';
    desc += '这个操作不能撤销，建议先导出当前数据。';

    C.ui
      .confirm({
        title: '导入备份会覆盖当前数据',
        desc: desc,
        confirmText: '覆盖导入',
        danger: true
      })
      .then(function (ok) {
        if (!ok) return;

        var snaps = plan.map(function (item) { return C.storage.snapshot(item.key); });
        try {
          plan.forEach(function (item) {
            C.storage.write(item.key, item.value);
          });
        } catch (err) {
          for (var i = snaps.length - 1; i >= 0; i -= 1) {
            C.storage.restore(snaps[i].key, snaps[i]);
          }
          C.ui.toast(err.message || '导入失败，已回滚到导入前的数据', { danger: true });
          return;
        }

        /* 备份里的主题可能与本机不同，导入后立刻应用，避免页面停在旧配色 */
        var next = settings();
        C.app.applyTheme(next.theme);
        C.ui.toast('已导入 ' + plan.length + ' 个键' + (fileName ? '（' + fileName + '）' : ''));
        render();
      });
  }

  function exportAll() {
      var data = {};
      C.constants.KEY_ORDER.forEach(function (key) {
        data[key] = C.storage.read(key);
      });
      var payload = {
        app: 'CHealth',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        keys: data
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'chealth-backup-' + C.utils.date.todayKey() + '.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      global.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      C.ui.toast('已导出备份，文件在本机下载目录');
    }

    function clearAll() {
      C.ui
        .confirm({
          title: '清空全部本地数据？',
          desc: '九个键都会被删除，然后重新写入默认值。这个操作不能撤销，建议先导出备份。',
          confirmText: '清空',
          danger: true,
          requireText: '删除'
        })
        .then(function (ok) {
          if (!ok) return;
          C.storage.resetAll();
          var next = settings();
          C.app.applyTheme(next.theme);
          C.ui.toast('已清空，九个键回到默认值');
          render();
        });
    }

    function card(title, sub, children, extras) {
      var head = dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: title }),
          sub ? dom.el('span', { class: 'app-card__sub', text: sub }) : null
        ])
      ]);
      var node = dom.el('section', { class: 'app-card glass glass--card' }, [head].concat(children || [], extras || []));
      return node;
    }

    function kv(label, value) {
      return dom.el('div', { class: 'app-kv__row' }, [
        dom.el('dt', { text: label }),
        dom.el('dd', { text: value })
      ]);
    }
  };
}(window));
