/*
 * B08 药品台账视图
 * 三块：搜索候选（M09）、今日/昨日打卡（B08 面板 + C09）、药品卡片网格。
 * 图片在 C08 里压缩成 ≤100KB 的 JPEG，表单只负责选择、预览与移除。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;

  C.views = C.views || {};

  C.views.medicine = function (root) {
    var checkinOffset = 0;
    var keyword = '';
    var activeIndex = -1;
    var candidates = [];

    render();

    function checkinKey() {
      return date.addDays(date.todayKey(), -checkinOffset);
    }

    function render() {
      dom.clear(root);
      var active = C.controllers.medicine.listActive();
      var archived = C.controllers.medicine.listArchived();

      var wrap = dom.el('div', { class: 'page-stack' });
      wrap.appendChild(searchCard(active));
      wrap.appendChild(checkinPanel(active));
      if (active.length) {
        var grid = dom.el('div', { class: 'medicine-grid' });
        active.forEach(function (medicine) { grid.appendChild(medicineCard(medicine)); });
        wrap.appendChild(grid);
      } else {
        var empty = kit.emptyCard({
          art: 'pill',
          title: '还没有在服药品',
          desc: '搜索药品库，或手动录入第一种。'
        });
        var addFirst = dom.el('button', { class: 'btn btn--primary', type: 'button', text: '手动添加第一种' });
        addFirst.addEventListener('click', function () { openForm(null); });
        empty.querySelector('.empty-state').appendChild(addFirst);
        wrap.appendChild(empty);
      }
      if (archived.length) wrap.appendChild(archivedBlock(archived));
      root.appendChild(wrap);

      if (keyword) {
        var input = kit.one(root, '[data-search]');
        input.value = keyword;
        input.dispatchEvent(new Event('input'));
      }
    }

    /* ---------- 搜索 ---------- */

    function searchCard(active) {
      var input = dom.el('input', {
        class: 'medicine-search__input',
        type: 'search',
        id: 'medicine-search',
        autocomplete: 'off',
        placeholder: '搜索药品名称、别名或拼音',
        role: 'combobox',
        'aria-expanded': 'false',
        'aria-controls': 'medicine-candidates',
        'aria-autocomplete': 'list',
        'aria-label': '搜索药品',
        'data-search': ''
      });

      var clear = dom.el('button', { class: 'medicine-search__clear', type: 'button', 'aria-label': '清空搜索', hidden: 'hidden' }, [
        dom.icon('i-close')
      ]);

      var box = dom.el('div', { class: 'medicine-search__box' }, [
        dom.icon('i-search', 'medicine-search__icon'),
        input,
        clear
      ]);

      var list = dom.el('div', {
        class: 'medicine-candidates glass glass--solid',
        id: 'medicine-candidates',
        role: 'listbox',
        'aria-label': '药品候选',
        hidden: 'hidden'
      });

      var addButton = dom.el('button', { class: 'btn btn--primary', type: 'button' }, [
        dom.icon('i-plus'),
        dom.el('span', { text: '手动新增' })
      ]);
      addButton.addEventListener('click', function () { openForm(null); });

      var card = dom.el('section', { class: 'medicine-search glass glass--card' }, [
        dom.el('div', { class: 'medicine-search__row' }, [box, addButton]),
        list
      ]);

      input.addEventListener('input', function () {
        keyword = input.value;
        clear.hidden = !keyword;
        openCandidates();
      });

      input.addEventListener('keydown', function (event) {
        if (!candidates.length) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          activeIndex = event.key === 'ArrowDown'
            ? (activeIndex + 1) % candidates.length
            : (activeIndex - 1 + candidates.length) % candidates.length;
          highlight();
        } else if (event.key === 'Enter') {
          if (activeIndex >= 0 && candidates[activeIndex]) {
            event.preventDefault();
            choose(candidates[activeIndex]);
          }
        } else if (event.key === 'Escape') {
          closeCandidates();
        }
      });

      input.addEventListener('blur', function () {
        global.setTimeout(closeCandidates, 140);
      });

      clear.addEventListener('click', function () {
        keyword = '';
        input.value = '';
        clear.hidden = true;
        closeCandidates();
        input.focus();
      });

      function openCandidates() {
        candidates = C.controllers.medicineSearch.search(
          keyword,
          C.controllers.medicine.list().map(function (item) { return item.name; })
        );
        activeIndex = -1;
        dom.clear(list);
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');

        if (!keyword.trim()) {
          list.hidden = true;
          input.setAttribute('aria-expanded', 'false');
          return;
        }

        list.appendChild(
          dom.el('p', { class: 'medicine-candidates__head' }, [
            dom.el('span', { text: candidates.length ? '药品库 · 演示数据' : '没有匹配的药品' }),
            dom.el('span', { text: '↑↓ 选择 · Enter 填入 · Esc 关闭' })
          ])
        );

        if (!candidates.length) {
          list.appendChild(
            dom.el('p', {
              class: 'medicine-candidates__empty',
              text: '没找到也没关系，点「手动新增」直接录入就可以。'
            })
          );
          return;
        }

        candidates.forEach(function (item, index) {
          var option = dom.el('button', {
            class: 'medicine-candidate',
            type: 'button',
            role: 'option',
            id: 'medicine-option-' + index,
            'aria-selected': 'false'
          }, [
            dom.el('span', { class: 'medicine-candidate__name', text: item.name }),
            dom.el('span', {
              class: 'medicine-candidate__meta',
              text: item.defaultDosage + ' · ' + item.defaultFrequency + ' · ' + item.category
            })
          ]);
          option.addEventListener('mousedown', function (event) {
            event.preventDefault();
            choose(item);
          });
          list.appendChild(option);
        });
      }

      function highlight() {
        kit.all(list, '.medicine-candidate').forEach(function (node, index) {
          var on = index === activeIndex;
          node.classList.toggle('is-active', on);
          node.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (activeIndex >= 0) {
          input.setAttribute('aria-activedescendant', 'medicine-option-' + activeIndex);
        } else {
          input.removeAttribute('aria-activedescendant');
        }
      }

      function closeCandidates() {
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
      }

      function choose(item) {
        closeCandidates();
        keyword = '';
        input.value = '';
        clear.hidden = true;
        openForm(null, item);
      }

      return card;
    }

    /* ---------- 打卡面板 ---------- */

    function checkinPanel(active) {
      var key = checkinKey();
      var record = C.controllers.checkin.getByDate(key);
      var takenMap = {};
      if (record) {
        record.items.forEach(function (item) { takenMap[item.medicineId] = item.taken; });
      }

      var head = dom.el('div', { class: 'app-card__head' }, [
        dom.el('div', {}, [
          dom.el('h3', { class: 'app-card__title', text: '服药打卡' }),
          dom.el('span', {
            class: 'app-card__sub',
            text: record
              ? '已保存 ' + record.items.filter(function (item) { return item.taken; }).length + ' / ' + record.items.length + ' 项'
              : '今天还没有保存打卡'
          })
        ]),
        dom.el('div', { class: 'segmented checkin-dates' }, [
          dateButton('今日', 0),
          dateButton('昨日', 1)
        ])
      ]);

      var body = dom.el('div', { class: 'checkin-body' });

      if (!active.length) {
        body.appendChild(dom.el('p', { class: 'app-note', text: '台账为空，没有需要打卡的药品。先在上面添加第一种。' }));
      } else {
        var list = dom.el('ul', { class: 'checkin-list' });
        active.forEach(function (medicine) {
          var input = dom.el('input', { type: 'checkbox', id: 'checkin-' + medicine.id });
          input.checked = !!takenMap[medicine.id];
          input.addEventListener('change', updateCount);

          var row = dom.el('li', { class: 'checkin-row' }, [
            dom.el('label', { class: 'checkin-row__label', for: 'checkin-' + medicine.id }, [
              input,
              dom.el('span', { class: 'checkin-row__box', 'aria-hidden': 'true' }, [dom.icon('i-check')]),
              dom.el('span', { class: 'checkin-row__text' }, [
                dom.el('strong', { text: medicine.name }),
                dom.el('span', { text: medicine.dosage + ' · ' + medicine.frequency })
              ])
            ])
          ]);
          list.appendChild(row);
        });
        body.appendChild(list);

        var save = dom.el('button', { class: 'btn btn--primary', type: 'button', text: '保存打卡' });
        var counter = dom.el('span', { class: 'checkin-count', text: '已服 0 / ' + active.length });
        save.addEventListener('click', function () {
          var map = {};
          kit.all(body, 'input[type="checkbox"]').forEach(function (input) {
            map[input.id.replace('checkin-', '')] = input.checked;
          });
          var result = C.controllers.checkin.save(key, active, map);
          if (!result.valid) {
            C.ui.toast('打卡没有保存成功', { danger: true });
            return;
          }
          /* 只有保存「今天」的打卡才发水滴；补录昨天不动水滴账户 */
          var granted = checkinOffset ? 0 : C.controllers.garden.onCheckinDone(key);
          C.ui.toast(
            checkinOffset
              ? '昨日打卡已更新'
              : granted ? '今天的打卡已保存，获得 1 滴小水滴' : '今天的打卡已保存'
          );
          render();
        });

        body.appendChild(
          dom.el('div', { class: 'checkin-actions' }, [
            dom.el('span', { class: 'app-note', text: '保存后仍可修改，同一天只保留一条记录。' }),
            dom.el('div', { class: 'checkin-actions__right' }, [counter, save])
          ])
        );
        updateCount();
      }

      function updateCount() {
        var counter = kit.one(body, '.checkin-count');
        if (!counter) return;
        var total = kit.all(body, 'input[type="checkbox"]').length;
        var taken = kit.all(body, 'input[type="checkbox"]').filter(function (input) { return input.checked; }).length;
        counter.textContent = '已服 ' + taken + ' / ' + total;
      }

      function dateButton(label, offset) {
        var button = dom.el('button', {
          class: 'segmented__item',
          type: 'button',
          text: label,
          'aria-pressed': checkinOffset === offset ? 'true' : 'false'
        });
        button.addEventListener('click', function () {
          if (checkinOffset === offset) return;
          checkinOffset = offset;
          render();
        });
        return button;
      }

      return dom.el('section', { class: 'app-card glass glass--card' }, [head, body]);
    }

    /* ---------- 药品卡片 ---------- */

    function thumb(medicine, className) {
      if (medicine.imageData) {
        return dom.el('div', { class: className || 'medicine-card__thumb' }, [
          dom.el('img', { src: medicine.imageData, alt: medicine.name + ' 的图片' })
        ]);
      }
      return dom.el('div', { class: (className || 'medicine-card__thumb') + ' medicine-card__thumb--empty' }, [
        dom.icon('i-pill')
      ]);
    }

    function medicineCard(medicine) {
      var edit = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '编辑' });
      var archive = dom.el('button', { class: 'btn btn--ghost btn--small btn--quiet-danger', type: 'button', text: '归档' });
      edit.addEventListener('click', function () { openForm(medicine); });
      archive.addEventListener('click', function () { archiveMedicine(medicine); });

      return dom.el('article', { class: 'medicine-card glass glass--solid' }, [
        thumb(medicine),
        dom.el('div', { class: 'medicine-card__body' }, [
          dom.el('h3', { class: 'medicine-card__name', text: medicine.name }),
          dom.el('p', { class: 'medicine-card__dosage', text: medicine.dosage }),
          dom.el('p', { class: 'medicine-card__meta', text: medicine.frequency })
        ]),
        dom.el('div', { class: 'medicine-card__actions' }, [edit, archive])
      ]);
    }

    function archivedBlock(archived) {
      var list = dom.el('div', { class: 'medicine-archived__list' });
      archived.forEach(function (medicine) {
        var restore = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '恢复' });
        restore.addEventListener('click', function () {
          C.controllers.medicine.setArchived(medicine.id, false);
          C.ui.toast('「' + medicine.name + '」已恢复在服');
          render();
        });
        list.appendChild(
          dom.el('div', { class: 'medicine-archived__row' }, [
            dom.el('span', { class: 'medicine-archived__name', text: medicine.name }),
            dom.el('span', { class: 'medicine-archived__meta', text: medicine.dosage + ' · ' + medicine.frequency }),
            restore
          ])
        );
      });

      return dom.el('section', { class: 'app-card glass glass--card' }, [
        dom.el('div', { class: 'app-card__head' }, [
          dom.el('div', {}, [
            dom.el('h3', { class: 'app-card__title', text: '已归档 ' + archived.length + ' 种' }),
            dom.el('span', { class: 'app-card__sub', text: '归档后不再出现在打卡清单，历史打卡仍然保留' })
          ])
        ]),
        list
      ]);
    }

    function archiveMedicine(medicine) {
      C.ui
        .confirm({
          title: '归档「' + medicine.name + '」？',
          desc: '归档后它不再出现在每日打卡清单里，也无法新增打卡项；已有的历史打卡与图片都会保留，随时可以恢复。',
          confirmText: '归档'
        })
        .then(function (ok) {
          if (!ok) return;
          C.controllers.medicine.setArchived(medicine.id, true);
          C.ui.toast('已归档，历史打卡仍然保留');
          render();
        });
    }

    /* ---------- 新增/编辑弹窗 ---------- */

    function openForm(medicine, preset) {
      var isEdit = !!medicine;
      /* 药品库给的是 defaultDosage / defaultFrequency，这里统一成表单字段名 */
      var source = medicine || (preset ? {
        name: preset.name,
        dosage: preset.defaultDosage,
        frequency: preset.defaultFrequency
      } : { name: '', dosage: '', frequency: '' });
      var imageData = medicine ? (medicine.imageData || null) : null;

      function textField(id, label, value, placeholder, maxLength) {
        return dom.el('div', { class: 'field', 'data-field': id }, [
          dom.el('div', { class: 'field__label-row' }, [
            dom.el('label', { class: 'field__label', for: 'medicine-' + id, text: label }),
            dom.el('span', { class: 'field__required', 'aria-hidden': 'true', text: '*' }),
            dom.el('span', { class: 'field__count' }, [
              dom.el('span', { 'data-count-for': 'medicine-' + id, text: '0' }),
              ' / ' + maxLength
            ])
          ]),
          dom.el('input', {
            class: 'field__control',
            type: 'text',
            id: 'medicine-' + id,
            name: id,
            maxlength: String(maxLength),
            autocomplete: 'off',
            placeholder: placeholder,
            value: value
          }),
          dom.el('p', { class: 'field__error', 'data-error': id })
        ]);
      }

      var nameField = textField('name', '药品名称', source.name, '比如：奥美拉唑肠溶胶囊', 20);

      /*
       * 用量与频次改成「选 + 填」的组合（D-24）：
       * 数量填数字、单位下拉、次数点加减、时机点标签，不再让用户手写一整句。
       * 旧数据在这里预填，抠不出来的就留空让用户重选。
       */
      var legacyDose = medicine && !medicine.doseUnit ? C.entities.medicine.parseLegacyDosage(medicine.dosage) : null;
      var legacyFreq = medicine && !medicine.timesPerDay ? C.entities.medicine.parseLegacyFrequency(medicine.frequency) : null;
      /* 从药品库带出来的预设同样是自由文本，先试着解析成结构化，解析不出来就留空 */
      var presetDose = !medicine && preset ? C.entities.medicine.parseLegacyDosage(preset.defaultDosage) : null;
      var presetFreq = !medicine && preset ? C.entities.medicine.parseLegacyFrequency(preset.defaultFrequency) : null;
      var startAmount = (medicine && medicine.doseAmount) || (legacyDose && legacyDose.amount) || (presetDose && presetDose.amount) || '';
      var startUnit = (medicine && medicine.doseUnit) || (legacyDose && legacyDose.unit) || (presetDose && presetDose.unit) || '粒';
      var startTimes = (medicine && medicine.timesPerDay) || (legacyFreq && legacyFreq.times) || (presetFreq && presetFreq.times) || '1';
      var startTiming = (medicine && medicine.timing) || (legacyFreq && legacyFreq.timing) || (presetFreq && presetFreq.timing) || '';

      var amountInput = dom.el('input', {
        class: 'field__control dose-row__amount',
        type: 'text',
        inputmode: 'decimal',
        id: 'medicine-doseAmount',
        name: 'doseAmount',
        maxlength: '6',
        autocomplete: 'off',
        placeholder: '1',
        value: startAmount,
        'aria-label': '单次用量数量'
      });
      var unitSelect = dom.el('select', {
        class: 'field__control dose-row__unit',
        id: 'medicine-doseUnit',
        name: 'doseUnit',
        'aria-label': '用量单位'
      });
      C.entities.medicine.DOSE_UNITS.forEach(function (unit) {
        unitSelect.appendChild(dom.el('option', { value: unit, text: unit, selected: unit === startUnit ? 'selected' : null }));
      });

      var doseField = dom.el('div', { class: 'field', 'data-field': 'doseAmount' }, [
        dom.el('div', { class: 'field__label-row' }, [
          dom.el('label', { class: 'field__label', for: 'medicine-doseAmount', text: '单次用量' }),
          dom.el('span', { class: 'field__required', 'aria-hidden': 'true', text: '*' })
        ]),
        dom.el('div', { class: 'dose-row' }, [amountInput, unitSelect]),
        dom.el('p', { class: 'field__error', 'data-error': 'doseAmount' }),
        dom.el('p', { class: 'field__error', 'data-error': 'doseUnit' })
      ]);

      var timesInput = dom.el('input', {
        class: 'field__control stepper__input',
        type: 'text',
        inputmode: 'numeric',
        id: 'medicine-timesPerDay',
        name: 'timesPerDay',
        maxlength: '2',
        autocomplete: 'off',
        value: startTimes,
        'aria-label': '每天服用几次'
      });
      var stepDown = dom.el('button', { class: 'stepper__btn', type: 'button', 'aria-label': '减少一次', text: '−' });
      var stepUp = dom.el('button', { class: 'stepper__btn', type: 'button', 'aria-label': '增加一次', text: '+' });

      function step(delta) {
        var now = parseInt(timesInput.value, 10);
        if (!isFinite(now)) now = 1;
        var next = Math.min(10, Math.max(1, now + delta));
        timesInput.value = String(next);
        drawPreview();
      }
      stepDown.addEventListener('click', function () { step(-1); });
      stepUp.addEventListener('click', function () { step(1); });

      var timesField = dom.el('div', { class: 'field', 'data-field': 'timesPerDay' }, [
        dom.el('div', { class: 'field__label-row' }, [
          dom.el('label', { class: 'field__label', for: 'medicine-timesPerDay', text: '每天几次' }),
          dom.el('span', { class: 'field__required', 'aria-hidden': 'true', text: '*' })
        ]),
        dom.el('div', { class: 'stepper' }, [stepDown, timesInput, stepUp, dom.el('span', { class: 'stepper__suffix', text: '次 / 天' })]),
        dom.el('p', { class: 'field__error', 'data-error': 'timesPerDay' })
      ]);

      var timingChips = C.entities.medicine.TIMINGS.map(function (key) {
        var on = startTiming === key;
        return dom.el('button', {
          class: 'chip' + (on ? ' chip--selected' : ''),
          type: 'button',
          text: C.entities.medicine.TIMING_LABEL[key],
          'data-timing': key,
          'aria-pressed': on ? 'true' : 'false'
        });
      });
      var timingField = dom.el('div', { class: 'field', 'data-field': 'timing' }, [
        dom.el('span', { class: 'field__label' }, [
          '服用时机',
          dom.el('span', { class: 'field__optional', text: '可不选' })
        ]),
        dom.el('div', { class: 'chip-group', role: 'group', 'aria-label': '服用时机' }, timingChips),
        dom.el('p', { class: 'field__error', 'data-error': 'timing' })
      ]);

      /* 实时预览：把「1 粒 / 次 · 每日 3 次，饭后」拼出来给用户确认 */
      var previewLine = dom.el('p', { class: 'dose-preview', 'aria-live': 'polite' });
      var previewField = dom.el('div', { class: 'field field--wide' }, [previewLine]);

      function currentTiming() {
        var hit = timingChips.filter(function (chip) {
          return chip.getAttribute('aria-pressed') === 'true';
        });
        return hit.length ? hit[0].getAttribute('data-timing') : null;
      }

      function drawPreview() {
        var dose = C.entities.medicine.formatDosage(amountInput.value.trim(), unitSelect.value);
        var freq = C.entities.medicine.formatFrequency(timesInput.value.trim(), currentTiming());
        if (dose && freq) previewLine.textContent = dose + ' · ' + freq;
        else if (dose) previewLine.textContent = dose + '，每天几次还没填';
        else if (freq) previewLine.textContent = freq + '，用量还没填';
        else previewLine.textContent = '填好用量和次数后，这里会显示成一句完整的话';
      }

      [amountInput, timesInput].forEach(function (node) {
        node.addEventListener('input', drawPreview);
      });
      unitSelect.addEventListener('change', drawPreview);
      timingField.addEventListener('click', function (event) {
        var chip = event.target.closest('[data-timing]');
        if (!chip) return;
        var pressed = chip.getAttribute('aria-pressed') === 'true';
        /* 再点一次取消选择：不是每一种药都需要饭前饭后 */
        timingChips.forEach(function (other) {
          other.setAttribute('aria-pressed', 'false');
          other.classList.remove('chip--selected');
        });
        if (!pressed) {
          chip.setAttribute('aria-pressed', 'true');
          chip.classList.add('chip--selected');
        }
        drawPreview();
      });

      var preview = dom.el('div', { class: 'medicine-uploader__preview medicine-uploader__preview--empty' }, [
        dom.icon('i-image', 'medicine-uploader__placeholder')
      ]);
      var sizeText = dom.el('span', { class: 'medicine-uploader__size', text: '可选，压缩后不超过 100KB' });
      var fileInput = dom.el('input', {
        class: 'medicine-uploader__file',
        type: 'file',
        accept: 'image/jpeg,image/png,image/webp',
        id: 'medicine-image'
      });
      var pick = dom.el('button', { class: 'btn btn--secondary btn--small', type: 'button', text: '选择图片' });
      var removeImage = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '移除', hidden: imageData ? null : 'hidden' });

      pick.addEventListener('click', function () { fileInput.click(); });
      removeImage.addEventListener('click', function () {
        imageData = null;
        drawImage();
      });

      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        sizeText.textContent = '正在压缩…';
        C.controllers.medicine
          .compress(file)
          .then(function (data) {
            imageData = data;
            drawImage();
            C.ui.toast('图片已压缩到 ' + C.storage.formatBytes(C.entities.medicine.imageBytes(data)));
          })
          .catch(function (err) {
            sizeText.textContent = err.message;
            C.ui.toast(err.message, { danger: true });
          })
          .then(function () {
            fileInput.value = '';
          });
      });

      function drawImage() {
        dom.clear(preview);
        preview.classList.toggle('medicine-uploader__preview--empty', !imageData);
        if (imageData) {
          preview.appendChild(dom.el('img', { src: imageData, alt: '药品图片预览' }));
          sizeText.textContent = '压缩后 ' + C.storage.formatBytes(C.entities.medicine.imageBytes(imageData));
          removeImage.hidden = false;
        } else {
          preview.appendChild(dom.icon('i-image', 'medicine-uploader__placeholder'));
          sizeText.textContent = '可选，压缩后不超过 100KB';
          removeImage.hidden = true;
        }
      }

      var imageField = dom.el('div', { class: 'field', 'data-field': 'imageData' }, [
        dom.el('span', { class: 'field__label', text: '药品图片' }),
        dom.el('div', { class: 'medicine-uploader' }, [
          preview,
          dom.el('div', { class: 'medicine-uploader__actions' }, [pick, removeImage, sizeText, fileInput])
        ]),
        dom.el('p', { class: 'field__error', 'data-error': 'imageData' })
      ]);

      var form = dom.el('form', { class: 'modal-form', novalidate: 'novalidate' }, [
        nameField,
        doseField,
        timesField,
        timingField,
        previewField,
        imageField
      ]);

      var api = kit.modal({
        title: isEdit ? '编辑药品' : '添加药品',
        desc: isEdit
          ? '改名后历史打卡会一起显示新名称。'
          : '用量、次数与时机都只是记录，请按医嘱核对后再保存。',
        content: form,
        actions: [
          { label: '取消', variant: 'ghost', onClick: function (modalApi) { modalApi.close(); } },
          { label: isEdit ? '保存修改' : '保存', variant: 'primary', onClick: function (modalApi) { submit(modalApi); } }
        ]
      });

      drawImage();
      drawPreview();
      kit.bindCounters(form);

      function submit(modalApi) {
        kit.errors.clear(form);
        var payload = {
          name: kit.one(form, '[name="name"]').value,
          doseAmount: amountInput.value.trim(),
          doseUnit: unitSelect.value,
          timesPerDay: timesInput.value.trim(),
          timing: currentTiming(),
          imageData: imageData
        };
        var result = isEdit
          ? C.controllers.medicine.update(medicine.id, payload)
          : C.controllers.medicine.create(payload);

        if (!result.valid) {
          kit.errors.apply(form, result.errors);
          kit.errors.focusFirst(form);
          return;
        }

        modalApi.close();
        C.ui.toast(isEdit ? '已更新「' + result.value.name + '」' : '已添加「' + result.value.name + '」');
        render();
      }

      return api;
    }
  };
}(window));
