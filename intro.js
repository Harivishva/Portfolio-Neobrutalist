// The opening clip: colour bars fill the screen, a terminal types itself, then it drops into its place in the page.
(() => {
    const root = document.documentElement;
    if (!root.classList.contains("intro")) return;
    const terminal = document.getElementById("terminal"), bars = document.querySelector(".bars");
    const lines = [...terminal.querySelectorAll(".screen > p")], load = terminal.querySelector(".load i");
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    let over = false;

    bars.style.animation = "none"; // the 12 second bail-out in the stylesheet is only for when this file fails to load

    // Centre the terminal on screen, enlarged, without taking it out of the page
    scrollTo(0, 0);
    const box = terminal.getBoundingClientRect();
    const size = Math.min(innerWidth * 0.9 / box.width, innerHeight * 0.8 / box.height, 1.75);
    const centred = `translate(${innerWidth / 2 - box.left - box.width / 2}px, ${innerHeight / 2 - box.top - box.height / 2}px) scale(${size})`;
    terminal.style.transform = centred;
    lines.forEach((line) => { line.style.visibility = "hidden"; });

    const finish = () => {
        if (over) return;
        over = true;
        try { sessionStorage.setItem("intro", "1"); } catch (error) { }
        lines.forEach((line) => { line.style.visibility = ""; });
        terminal.querySelectorAll(".cmd span").forEach((span) => { if (span.dataset.text) span.textContent = span.dataset.text; });
        load.style.width = "";
        [...bars.children].forEach((bar, i) => bar.animate({ transform: ["none", `translateY(${i % 2 ? 101 : -101}%)`] }, { duration: 620, delay: 120 + i * 55, easing: "cubic-bezier(.75,0,.2,1)", fill: "both" }));
        const drop = terminal.animate({ transform: [centred, "none"] }, { duration: 760, delay: 120, easing: "cubic-bezier(.7,0,.15,1)", fill: "backwards" });
        terminal.style.transform = "";
        root.classList.add("landing");
        drop.onfinish = () => root.classList.remove("intro", "landing");
        setTimeout(() => { if (drop.playState !== "finished") drop.finish(); drop.onfinish(); }, 1400); // land even if the browser has paused animation
    };
    const type = async (line) => {
        const span = line.querySelector("span"), text = span.textContent;
        span.dataset.text = text; span.textContent = ""; line.style.visibility = ""; line.classList.add("typing");
        for (let i = 1; i <= text.length && !over; i++) { span.textContent = text.slice(0, i); await wait(38); }
        await wait(130); line.classList.remove("typing");
    };
    const play = async () => {
        if (document.hidden) await new Promise((done) => document.addEventListener("visibilitychange", done, { once: true })); // opened in a background tab
        await Promise.race([document.fonts.ready, wait(700)]);
        await wait(250);
        for (const line of lines) {
            if (over) return;
            if (line.classList.contains("cmd")) await type(line);
            else {
                if (line.classList.contains("load")) load.style.width = "0";
                line.style.visibility = ""; await wait(line.classList.contains("load") ? 30 : 330);
            }
        }
        for (let k = 1; k <= 20 && !over; k++) { load.style.width = k * 5 + "%"; await wait(28); }
        await wait(260); finish();
    };
    // Anyone in a hurry can scroll, click or press a key to go straight in
    for (const event of ["wheel", "touchmove", "pointerdown", "keydown"]) addEventListener(event, finish, { once: true, passive: true });
    play();
})();
