(function () {
    'use strict';

    var RIDER_FEE = 400000; // phụ thu xế chở, đồng/khách/ngày
    var TOURS = {
        '2n1d': { days: 2, name: '2 ngày 1 đêm' },
        '3n2d': { days: 3, name: '3 ngày 2 đêm' },
        '4n3d': { days: 4, name: '4 ngày 3 đêm' },
        '5n4d': { days: 5, name: '5 ngày 4 đêm Hà Giang – Cao Bằng' }
    };
    var wide = window.matchMedia('(min-width: 960px)').matches;

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
    function money(n) { return n.toLocaleString('vi-VN') + 'đ'; }
    function readMoney(el) { return parseInt(el.textContent.replace(/\D/g, ''), 10); }

    /* ---------- Menu ---------- */
    var nav = $('#site-nav');
    var toggle = $('.menu-toggle');

    function setMenu(open) {
        nav.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', open);
        toggle.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
    }
    toggle.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

    if (window.IntersectionObserver) {
        var links = $$('a', nav);
        var spy = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                links.forEach(function (a) {
                    if (a.hash === '#' + entry.target.id) a.classList.toggle('is-current', entry.isIntersecting);
                });
            });
        }, { rootMargin: '-45% 0px -54% 0px' });
        $$('main > section').forEach(function (s) { spy.observe(s); });
    }

    /* ---------- Mục gập: trong HTML để mở sẵn, điện thoại thì thu gọn cho ngắn trang ---------- */
    $$('details[data-open]').forEach(function (d) {
        d.open = d.dataset.open === 'all' || (d.dataset.open === 'wide' && wide);
    });

    function press(group, value) {
        $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.duration === value); });
    }

    /* ---------- Bảng giá: xem từng thời lượng ---------- */
    var priceFilter = $('#price-filter');
    function showPrices(duration) {
        press(priceFilter, duration);
        $$('#price-table [data-duration]').forEach(function (body) { body.hidden = body.dataset.duration !== duration; });
    }
    priceFilter.addEventListener('click', function (e) {
        if (e.target.dataset.duration) showPrices(e.target.dataset.duration);
    });

    /* ---------- Lịch trình: chọn thời lượng, rồi chọn tuyến ---------- */
    var tourFilter = $('#tour-filter');
    var tabs = $$('.tour-tabs [role="tab"]');

    function openTab(tab, focus) {
        press(tourFilter, tab.dataset.duration);
        tabs.forEach(function (t) {
            var on = t === tab;
            t.hidden = t.dataset.duration !== tab.dataset.duration;
            t.setAttribute('aria-selected', on);
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).classList.toggle('is-active', on);
        });
        tab.parentNode.hidden = tabsOf(tab.dataset.duration).length < 2;
        if (focus) tab.focus();
    }
    function tabsOf(duration) {
        return tabs.filter(function (t) { return t.dataset.duration === duration; });
    }
    tourFilter.addEventListener('click', function (e) {
        if (e.target.dataset.duration) openTab(tabsOf(e.target.dataset.duration)[0]);
    });
    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () { openTab(tab); });
        tab.addEventListener('keydown', function (e) {
            var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            var group = tabsOf(tab.dataset.duration);
            openTab(group[(group.indexOf(tab) + step + group.length) % group.length], true);
        });
    });
    openTab(tabsOf('3n2d')[0]);

    /* ---------- Tính giá: số liệu lấy từ chính nội dung trên trang ---------- */
    var form = $('#calc');
    var f = form.elements;

    var prices = {};
    $$('#price-table tbody').forEach(function (body) {
        prices[body.dataset.duration] = $$('tr[data-min]', body).map(function (tr) {
            return { min: +tr.dataset.min, max: +tr.dataset.max, unit: $$('td', tr).map(readMoney) };
        });
    });
    var carPrices = {};
    $$('[data-car]').forEach(function (el) { carPrices[el.dataset.car] = readMoney($('dd', el)); });
    var busPrices = { single: readMoney($('#bus-single')), double: readMoney($('#bus-double')) };
    var bikes = $$('[data-bike]').map(function (el) {
        return { name: el.dataset.bike, price: readMoney($('strong', el)), el: el };
    });
    bikes.forEach(function (b, i) { f.bike.add(new Option(b.name + ' (' + money(b.price) + '/ngày)', i)); });

    function fillRoutes(selected) {
        var routes = tabsOf(f.duration.value);
        f.route.length = 0;
        if (routes.length > 1) f.route.add(new Option('Nhờ Dương tư vấn', ''));
        routes.forEach(function (t) { f.route.add(new Option(t.dataset.route, t.dataset.route)); });
        if (selected) f.route.value = selected;
    }

    function num(name) {
        var el = f[name];
        var v = parseInt(el.value, 10);
        if (isNaN(v)) v = +el.min;
        return Math.min(+el.max, Math.max(+el.min, v));
    }
    // Chữ trên lựa chọn đang bật của một nhóm radio
    function label(name) { return $('[name="' + name + '"]:checked', form).parentNode.textContent.trim(); }

    // Trả về { lines: [[tên, diễn giải, số tiền]], total: số hoặc null (cần liên hệ), note, info: [...] }
    function quoteTour() {
        var adults = num('adults'), kids = num('kids'), babies = num('babies');
        var people = adults + kids; // trẻ dưới 5 tuổi miễn phí, không tính vào mức giá
        var dur = f.duration.value;
        var transport = f.transport.value;
        var riders = Math.min(num('riders'), people);
        var info = [
            'Tour: ' + TOURS[dur].name + (f.route.value && dur !== '5n4d' ? ', ' + f.route.value : ''),
            'Gói: ' + label('package'),
            'Số khách: ' + adults + ' người từ 10 tuổi' + (kids ? ', ' + kids + ' trẻ 5 đến dưới 10 tuổi' : '') + (babies ? ', ' + babies + ' trẻ dưới 5 tuổi' : ''),
            'Phương tiện: ' + label('transport') + (transport === 'rider' ? ' (' + riders + ' khách)' : ''),
            'Thời điểm: ' + label('season')
        ];
        var row = (prices[dur] || []).filter(function (r) { return people >= r.min && people <= r.max; })[0];
        if (!row) {
            var why = dur === '5n4d' ? 'Tour Hà Giang – Cao Bằng báo giá theo số lượng đoàn.'
                : people > 15 ? 'Đoàn trên 15 khách có báo giá riêng.'
                : 'Tour này niêm yết giá từ 2 khách, đi một mình có báo giá riêng.';
            return { lines: [], total: null, note: why + ' Bạn gửi thông tin qua Zalo để Dương báo giá nhé.', info: info };
        }
        var unit = row.unit[+f.package.value];
        var lines = [['Khách từ 10 tuổi', adults + ' × ' + money(unit), adults * unit]];
        if (kids) lines.push(['Trẻ 5 đến dưới 10 tuổi', kids + ' × ' + money(unit / 2), kids * unit / 2]);
        if (babies) lines.push(['Trẻ dưới 5 tuổi', babies + ' trẻ', 0]);
        var season = +f.season.value;
        if (season) lines.push(['Phụ thu ' + (season === 10 ? 'ngày lễ' : 'Tết Âm lịch'), season + '% giá tour', (adults + kids / 2) * unit * season / 100]);
        if (transport === 'rider') lines.push(['Xế chở', riders + ' khách × ' + TOURS[dur].days + ' ngày × ' + money(RIDER_FEE), riders * TOURS[dur].days * RIDER_FEE]);
        return { lines: lines, note: 'Đã gồm xe cabin hai chiều, ăn uống, vé tham quan, phòng nghỉ và phương tiện.', info: info };
    }

    function quoteBike() {
        var bike = bikes[f.bike.value], n = num('bikes'), days = num('days');
        var lines = [[bike.name, n + ' xe × ' + days + ' ngày × ' + money(bike.price), n * days * bike.price]];
        [['single', 'Cabin đơn khứ hồi'], ['double', 'Cabin đôi khứ hồi']].forEach(function (t) {
            var q = num(t[0]);
            if (q) lines.push([t[1], q + ' × ' + money(busPrices[t[0]]), q * busPrices[t[0]]]);
        });
        return {
            lines: lines,
            note: 'Kèm mũ bảo hiểm, áo mưa, bọc giày, dây buộc đồ, bản đồ. Miễn phí phòng dorm khi đến sớm.',
            info: ['Thuê xe máy: ' + bike.name, 'Số lượng: ' + n + ' xe, ' + days + ' ngày']
                .concat(lines.slice(1).map(function (l) { return l[0] + ': ' + l[1]; }))
        };
    }

    function quoteCar() {
        var n = num('cars'), unit = carPrices[f.carDuration.value], name = TOURS[f.carDuration.value].name;
        return {
            lines: [['Xe 7 chỗ, ' + name, n + ' xe × ' + money(unit), n * unit]],
            note: 'Đã gồm xăng và lái xe. Chưa gồm ăn uống và chi phí nghỉ của lái xe.',
            info: ['Thuê xe 7 chỗ: ' + name, 'Số lượng: ' + n + ' xe']
        };
    }

    var current;
    function render() {
        var service = f.service.value;
        $$('[data-service]', form).forEach(function (el) { el.hidden = el.dataset.service !== service; });
        $('[data-show="rider"]').hidden = f.transport.value !== 'rider';

        current = { tour: quoteTour, bike: quoteBike, car: quoteCar }[service]();
        if (current.total !== null) current.total = current.lines.reduce(function (sum, l) { return sum + l[2]; }, 0);

        var list = $('#quote-lines');
        list.textContent = '';
        current.lines.forEach(function (l) {
            var row = document.createElement('div'), dt = document.createElement('dt'), sub = document.createElement('small'), dd = document.createElement('dd');
            dt.textContent = l[0];
            sub.textContent = l[1];
            dt.appendChild(sub);
            dd.textContent = l[2] ? money(l[2]) : 'Miễn phí';
            row.appendChild(dt);
            row.appendChild(dd);
            list.appendChild(row);
        });
        $('#quote-total').textContent = $('#quick-total').textContent = current.total === null ? 'Liên hệ báo giá' : money(current.total);
        $('#quote-note').textContent = current.note;
        $('#quote-status').textContent = '';
        $('.quick-bar__total span').textContent = 'Tổng dự kiến';

        $$('.stepper', form).forEach(function (s) {
            var input = $('input', s), btns = $$('button', s), v = num(input.name);
            btns[0].disabled = v <= +input.min;
            btns[1].disabled = v >= +input.max;
        });
    }

    $$('.stepper', form).forEach(function (s) {
        var input = $('input', s), name = $('label', s.parentNode).textContent.replace(/\s+/g, ' ');
        [[-1, '−', 'Bớt'], [1, '+', 'Thêm']].forEach(function (d) {
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = d[1];
            b.setAttribute('aria-label', d[2] + ': ' + name);
            b.addEventListener('click', function () {
                input.value = num(input.name) + d[0];
                input.value = num(input.name);
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });
            s.insertBefore(b, d[0] < 0 ? input : null);
        });
        input.addEventListener('change', function () { input.value = num(input.name); });
    });

    form.addEventListener('input', function (e) {
        if (e.target.name === 'duration') fillRoutes();
        // Mặc định cả đoàn cần xế, khách tự giảm nếu có người tự lái
        if (['adults', 'kids', 'transport'].indexOf(e.target.name) > -1) f.riders.value = num('adults') + num('kids');
        render();
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); });

    $$('[data-pick-tour]').forEach(function (a) {
        a.addEventListener('click', function () {
            var tab = document.getElementById('tab-' + a.dataset.pickTour);
            f.service.value = 'tour';
            f.duration.value = tab.dataset.duration;
            fillRoutes(tab.dataset.route);
            render();
        });
    });
    bikes.forEach(function (b, i) {
        $('a', b.el).addEventListener('click', function () {
            f.service.value = 'bike';
            f.bike.value = i;
            render();
        });
    });

    // Chạm vào một mức giá trong bảng: điền sẵn thời lượng, gói, số khách
    $$('#price-table tr[data-min]').forEach(function (tr) {
        $$('td', tr).forEach(function (td, pkg) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'price-pick';
            b.textContent = td.textContent;
            b.setAttribute('aria-label', td.textContent + ' đồng, ' + $('th', tr).textContent + ', gói ' + (pkg ? 'Nâng Cao' : 'Tiêu Chuẩn') + '. Tính tổng');
            b.addEventListener('click', function () {
                f.service.value = 'tour';
                f.duration.value = tr.parentNode.dataset.duration;
                f.package.value = pkg;
                f.adults.value = f.riders.value = tr.dataset.min;
                f.kids.value = 0;
                fillRoutes();
                render();
                $('#tinh-gia').scrollIntoView();
            });
            td.textContent = '';
            td.appendChild(b);
        });
    });
    showPrices('3n2d');

    // Điện thoại: đang điền mà chưa thấy tổng tiền thì hiện tổng ở thanh dưới cùng
    if (window.IntersectionObserver) {
        var seen = {};
        var barWatch = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) { seen[e.target.id] = e.isIntersecting; });
            $('#quick-bar').classList.toggle('is-quote', !!seen['calc-form'] && !seen['quote-total']);
        }, { rootMargin: '-25% 0px -60px 0px' });
        barWatch.observe($('#calc-form'));
        barWatch.observe($('#quote-total'));
    }

    /* ---------- Sao chép báo giá ---------- */
    function message() {
        var date = f.date.value.split('-').reverse().join('/');
        return ['Chào Dương, mình muốn tư vấn:']
            .concat(f.name.value.trim() ? ['Tên: ' + f.name.value.trim()] : [])
            .concat(current.info)
            .concat(['Ngày đi: ' + (date || 'chưa chốt')])
            .concat(['Chi phí dự kiến: ' + (current.total === null ? 'nhờ báo giá' : money(current.total))])
            .join('\n');
    }
    // execCommand chạy đồng bộ nên vẫn kịp sao chép trước khi trình duyệt chuyển sang Zalo
    function copy() {
        var area = document.createElement('textarea');
        area.value = message();
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;top:0;opacity:0';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { /* xử lý bên dưới */ }
        area.remove();
        if (!ok && navigator.clipboard) {
            navigator.clipboard.writeText(message()).then(function () { copied(true); }, function () { copied(false); });
        } else {
            copied(ok);
        }
    }
    function copied(ok) {
        $('#quote-status').textContent = ok
            ? 'Đã sao chép. Bạn dán vào khung chat Zalo để gửi.'
            : 'Trình duyệt chặn sao chép. Bạn nhắn Zalo 085 333 3222 giúp nhé.';
        if (ok) $('.quick-bar__total span').textContent = 'Đã chép, dán vào Zalo';
    }
    $('#quote-copy').addEventListener('click', copy);
    $$('[data-send]').forEach(function (a) { a.addEventListener('click', copy); });

    var now = new Date();
    f.date.min = [now.getFullYear(), ('0' + (now.getMonth() + 1)).slice(-2), ('0' + now.getDate()).slice(-2)].join('-');
    f.bike.value = 1;
    fillRoutes();
    render();

    /* ---------- Xem phản hồi cỡ lớn ---------- */
    var box = $('#lightbox');
    if (box.showModal) {
        $$('.reviews a').forEach(function (a) {
            a.addEventListener('click', function (e) {
                e.preventDefault();
                $('img', box).src = a.href;
                $('img', box).alt = $('img', a).alt;
                box.showModal();
            });
        });
        box.addEventListener('click', function (e) { if (e.target !== $('img', box)) box.close(); });
    }
})();
