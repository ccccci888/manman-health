/*
 * B11 关于视图（骨架阶段）
 * 纯静态：版本、三条取向、免责声明与项目信息。免责声明全文可见、不折叠。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;

  C.views = C.views || {};

  C.views.about = function (root) {
    dom.clear(root);

    var hero = dom.el('section', { class: 'app-hero glass glass--card' }, [
      dom.el('div', {}, [
        dom.el('p', { class: 'view__eyebrow', text: 'ABOUT · V1.0.0' }),
        dom.el('h2', { class: 'app-hero__greeting', text: '慢慢健康' }),
        dom.el('p', {
          class: 'app-hero__line',
          text: '个人慢性病综合健康日志管理系统。不追着你打卡，只帮你把日子记下来，再一起看看变化。'
        }),
        dom.el('p', {
          class: 'app-hero__line',
          style: 'margin-top:10px;font-size:12.5px',
          text: '纯前端 · 本地存储 · 离线可用 · 无需账号'
        })
      ]),
      dom.el('span', { class: 'app-hero__badge', text: '数据只在这台设备' })
    ]);

    var values = dom.el('section', { class: 'app-card glass glass--card app-card--large' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '三条取向' }),
          dom.el('span', { class: 'app-card__sub', text: '决定了这个应用长什么样、怎么说话' })
        ])
      ]),
      dom.el('p', {
        class: 'about-lead',
        text: '很多健康应用把记录变成任务：没记就红点，断了就扣分。这个项目想反过来——记录是为了回看，不是为了被评价。'
      }),
      dom.el('div', { class: 'about-values' }, [
        value('安静记录，长期陪伴', '界面低饱和、动效克制，不制造紧迫感。'),
        value('先看趋势，再谈改变', '指数只做参考，不做诊断，也不替代医嘱。'),
        value('数据只属于你', '没有账号、没有上传、没有埋点，清空即消失。')
      ])
    ]);

    var features = dom.el('section', { class: 'app-card glass glass--card app-card--large' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '能做什么' }),
          dom.el('span', { class: 'app-card__sub', text: '九个页面，覆盖记录、台账、回顾与设置' })
        ])
      ]),
      dom.el('ul', { class: 'app-key-list' }, [
        feature('慢病档案', '名称与忌口标签，归档后历史仍保留'),
        feature('症状日志', '1–10 分记录不适，按日期时间线排列'),
        feature('饮食记录', '三餐与加餐、忌口勾选、备注'),
        feature('睡眠记录', '跨天时长、星级与备注'),
        feature('药品台账', '固定清单、每日打卡、图片可选'),
        feature('历史与趋势', '日期筛选、7/30 天三条曲线、按日分组'),
        feature('健康花园', '记录与达标换水滴，浇水促成长'),
        feature('设置与关于', '主题、目标睡眠、数据导出与免责声明')
      ])
    ]);

    var meta = dom.el('section', { class: 'app-card glass glass--card' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '项目信息' }),
          dom.el('span', { class: 'app-card__sub', text: '关于这个应用' })
        ])
      ]),
      dom.el('dl', { class: 'app-kv' }, [
        kv('运行方式', '双击 HTML 即可使用，也可部署为纯静态站点'),
        kv('技术栈', 'HTML + CSS + 原生 JavaScript'),
        kv('数据存储', '浏览器本地存储，九个键，清空即消失'),
      ])
    ]);

    var legal = dom.el('section', { class: 'app-card about-legal' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '医疗免责声明' }),
          dom.el('span', { class: 'app-card__sub', text: '请先读这一段' })
        ])
      ]),
      dom.el('ol', {}, [
        dom.el('li', { text: '本系统仅用于个人健康日志记录与趋势观察，不提供医学诊断、用药建议或治疗方案。' }),
        dom.el('li', { text: '健康指数是自我管理的参考分，不具临床意义，不能作为就医或停药依据。' }),
        dom.el('li', { text: '药品库为演示数据，用法用量请以医嘱和药品说明书为准。' }),
        dom.el('li', { text: '记录缺失、设备时间被修改都会影响指数与趋势，请结合实际情况理解。' }),
        dom.el('li', { text: '如有身体不适，请及时就医；紧急情况请立即联系急救。' })
      ])
    ]);

    var a11y = dom.el('section', { class: 'app-card glass glass--card' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '无障碍' }),
          dom.el('span', { class: 'app-card__sub', text: '键盘、读屏与低动效偏好' })
        ])
      ]),
      dom.el('p', {
        class: 'app-note',
        text: '所有交互都可用键盘完成：Tab 顺序与视觉一致，弹窗内焦点循环、Esc 关闭、关闭后焦点回到触发处；Toast 通过 aria-live 播报；开启“减少动态效果”后，过渡会压到最短。'
      })
    ]);

    var changelog = dom.el('section', { class: 'app-card glass glass--card' }, [
      dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '版本记录' }),
          dom.el('span', { class: 'app-card__sub', text: '按迭代推进' })
        ])
      ]),
      dom.el('dl', { class: 'app-kv' }, [
        kv('v1.2 · 2026-11', '症状页加入记录症状插画，保存后右侧即时同步'),
        kv('v1.1 · 2026-11', '健康花园接入插画、用药用量改为选择式、饮食与睡眠页加入陪伴形象'),
        kv('v1.0 · 2026-11', '九个页面全部接真实数据，支持导出、导入与清空'),
        kv('v0.9 · 2026-10', '首页、记录、历史、花园与设置的视觉定稿')
      ]),
      /* 页面打开的是哪一版，一眼能看出来——比「怎么还是老样子」好排查 */
      dom.el('p', { class: 'app-note', text: '当前构建：' + buildLabel() })
    ]);

    root.appendChild(hero);
    root.appendChild(dom.el('div', { style: 'margin-top:16px' }, [values]));
    root.appendChild(dom.el('div', { class: 'app-grid', style: 'margin-top:16px' }, [features, meta]));
    root.appendChild(dom.el('div', { class: 'app-grid', style: 'margin-top:16px' }, [legal, dom.el('div', { class: 'app-stack' }, [a11y, changelog])]));

    function value(title, desc) {
      return dom.el('div', { class: 'about-value' }, [
        dom.el('strong', { text: title }),
        dom.el('span', { text: desc })
      ]);
    }

    function feature(name, desc) {
      return dom.el('li', { class: 'app-key' }, [
        dom.el('code', { text: name, style: 'font-family:var(--font-sans);font-size:12.5px;font-weight:600' }),
        dom.el('span', { text: desc })
      ]);
    }

    function kv(label, value) {
      return dom.el('div', { class: 'app-kv__row' }, [
        dom.el('dt', { text: label }),
        dom.el('dd', { text: value })
      ]);
    }

    /* 构建标记由 tools/bump-version.py 与资源版本号一起写进 <html data-build> */
    function buildLabel() {
      var stamp = document.documentElement.getAttribute('data-build') || '';
      var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})?$/.exec(stamp);
      if (!m) return stamp || '本地预览';
      return m[1] + '-' + m[2] + '-' + m[3] + ' · ' + m[4] + (m[5] ? ':' + m[5] : ' 时');
    }
  };
}(window));
