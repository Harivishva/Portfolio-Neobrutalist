const menuBtn = document.querySelector(".menu-btn");
const navLinks = document.querySelector(".nav-links");
function setMenu(open) {
    navLinks.classList.toggle("active", open);
    menuBtn.setAttribute("aria-expanded", open);
}
menuBtn.addEventListener("click", () => setMenu(!navLinks.classList.contains("active")));
navLinks.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
});

// The form is handled by Netlify Forms (see the data-netlify attribute in index.html)
const form = document.getElementById("contactForm");
const sendBtn = form.querySelector("button[type=submit]");
form.addEventListener("submit", async (event) => {
    event.preventDefault();
    sendBtn.disabled = true;
    try {
        const response = await fetch("/", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(new FormData(form)).toString()
        });
        if (!response.ok) {
            throw new Error("Form submission failed: " + response.status);
        }
        showAlert("successAlert");
        document.dispatchEvent(new Event("message-sent")); // launches the 3D rocket
        form.reset();
    } catch (error) {
        showAlert("failureAlert");
        console.error(error);
    } finally {
        sendBtn.disabled = false;
    }
});

let alertTimer;
function showAlert(id) {
    const alertBox = document.getElementById(id);
    document.querySelectorAll(".toast.show").forEach((toast) => toast.classList.remove("show"));
    alertBox.classList.add("show");
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => alertBox.classList.remove("show"), 6000);
}

function closeAlert(button) {
    button.parentElement.classList.remove("show");
}

// Project slideshow: every project is a strip, and the chosen one slides open
const deck = document.getElementById("deck");
const slides = [...deck.children];
const spines = slides.map((slide) => slide.querySelector(".spine"));
const projects = document.getElementById("projects");
const prev = document.getElementById("prev"), next = document.getElementById("next");
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)");
const stacked = matchMedia("(max-width: 1100px)"); // on smaller screens the strips lie on top of each other
let current = -1;
function goTo(index) {
    index = Math.min(slides.length - 1, Math.max(0, index));
    if (index === current) return;
    current = index;
    projects.style.backgroundColor = slides[index].dataset.bg;
    document.getElementById("count").textContent = `${index + 1} of ${slides.length}`;
    prev.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    slides.forEach((slide, i) => {
        slide.classList.toggle("open", i === index);
        spines[i].setAttribute("aria-expanded", i === index);
        slide.querySelector(".panel").inert = i !== index;
    });
}
// When stacked, a panel closing above would push the opened one off the screen, so scroll to where it will end up
function follow() {
    if (!stacked.matches) return;
    const strip = spines[0].offsetHeight + 3;
    const top = deck.getBoundingClientRect().top + scrollY + current * strip - 84;
    scrollTo({ top, behavior: calmMotion.matches ? "instant" : "smooth" });
}
prev.addEventListener("click", () => goTo(current - 1));
next.addEventListener("click", () => goTo(current + 1));
spines.forEach((spine, i) => spine.addEventListener("click", () => { if (i !== current) { goTo(i); follow(); } }));
deck.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!step || !event.target.closest(".spine")) return;
    event.preventDefault();
    goTo(current + step);
    spines[current].focus({ preventScroll: true });
    follow();
});
goTo(0);

// Links to a single project, such as the ones in the hackathon table, open its slide
function openProject(hash, jump) {
    const index = slides.findIndex((slide) => "#" + slide.id === hash);
    if (index < 0) return false;
    goTo(index);
    if (stacked.matches) follow();
    else projects.scrollIntoView({ behavior: jump || calmMotion.matches ? "instant" : "smooth" });
    return true;
}
document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && openProject(link.hash)) { event.preventDefault(); history.pushState(null, "", link.hash); }
});
if (location.hash) addEventListener("load", () => openProject(location.hash, true));

// Screenshots open in a window on top of the page
const shot = document.getElementById("shot");
document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-shot]");
    if (!link || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const image = shot.querySelector("img");
    image.src = link.href;
    image.alt = link.dataset.shot;
    shot.querySelector("span").textContent = link.closest(".slide").querySelector("h3").textContent;
    shot.showModal();
});
shot.addEventListener("click", (event) => { if (event.target === shot || event.target.closest("button")) shot.close(); });

// The menu marks the section being read
const menuLinks = [...document.querySelectorAll(".nav-links a, .hire")];
const marker = document.querySelector(".marker");
function moveMarker(link = navLinks.querySelector("[aria-current]")) {
    marker.classList.toggle("on", !!link);
    if (!link) return;
    marker.style.setProperty("--x", link.offsetLeft + "px");
    marker.style.setProperty("--w", link.offsetWidth + "px");
}
navLinks.addEventListener("pointerover", (event) => { const link = event.target.closest("a"); if (link) moveMarker(link); });
navLinks.addEventListener("pointerleave", () => moveMarker());
new ResizeObserver(() => moveMarker()).observe(navLinks);
const reading = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
        const link = menuLinks.find((item) => item.hash === "#" + entry.target.id);
        if (entry.isIntersecting) link?.setAttribute("aria-current", "true"); else link?.removeAttribute("aria-current");
    });
    moveMarker();
}, { rootMargin: "-45% 0px -55%" });
document.querySelectorAll("main > section").forEach((section) => reading.observe(section));

// When the profile windows come into view they slide up one after the other, and the GitHub window asks GitHub for today's details
const windows = [...document.querySelectorAll(".window")];
new IntersectionObserver((entries, observer) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    if (!calmMotion.matches) windows.forEach((item, i) => item.animate({ transform: ["translateY(70px)", "none"] }, { duration: 420, delay: i * 90, easing: "cubic-bezier(.2,1.5,.4,1)", fill: "backwards" }));
    fetch("https://api.github.com/users/Harivishva/repos?per_page=100")
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((repos) => {
            document.getElementById("gh-repos").textContent = repos.length;
            repos.forEach((repo) => {
                const label = document.querySelector(`[data-repo="${CSS.escape(repo.name)}"]`);
                if (label && repo.language) label.textContent = repo.language;
            });
        })
        .catch(() => { }); // the details already on the page stay
}).observe(document.getElementById("profiles"));
