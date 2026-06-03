export function createHud({ onEnter }) {
  const overlay = document.createElement("section");
  overlay.className = "scene-overlay";
  overlay.setAttribute("aria-label", "몽화");
  overlay.tabIndex = 0;

  const petalField = document.createElement("div");
  petalField.className = "splash-petals";
  petalField.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 18; index += 1) {
    const petal = document.createElement("i");
    petal.style.setProperty("--i", index);
    petal.style.setProperty("--x", `${8 + ((index * 17) % 84)}%`);
    petal.style.setProperty("--drift", `${((index % 7) - 3) * 24}px`);
    petal.style.setProperty("--delay", `${index * -0.73}s`);
    petal.style.setProperty("--duration", `${7.5 + (index % 5) * 0.9}s`);
    petalField.append(petal);
  }

  const shell = document.createElement("div");
  shell.className = "splash-shell";

  const title = document.createElement("h1");
  title.className = "splash-title";
  title.textContent = "夢花";

  const storyTitle = document.createElement("p");
  storyTitle.className = "splash-story-title";
  storyTitle.textContent = "꿈이 피어나는 섬";

  const storyDetail = document.createElement("p");
  storyDetail.className = "splash-story-detail";
  storyDetail.textContent = "머무는 시선마다 상상은 조용히 형태를 갖춰갑니다.";

  const focusHint = document.createElement("p");
  focusHint.className = "splash-focus-hint";
  focusHint.textContent = "화면을 클릭해 꿈에 초점을 맞춰보세요";

  shell.append(title, storyTitle, storyDetail, focusHint);
  overlay.append(petalField, shell);

  const hud = document.createElement("div");
  hud.className = "scene-hud";
  hud.textContent = "배: 꽃잎 길을 따라 섬으로 가보세요";
  hud.classList.add("is-hidden");

  const guide = document.createElement("div");
  guide.className = "scene-guide";
  guide.setAttribute("role", "status");
  guide.setAttribute("aria-live", "polite");

  document.body.append(overlay, hud, guide);
  overlay.addEventListener("click", onEnter);

  function handlePointerMove(event) {
    const x = (event.clientX / window.innerWidth - 0.5).toFixed(3);
    const y = (event.clientY / window.innerHeight - 0.5).toFixed(3);
    overlay.style.setProperty("--mx", x);
    overlay.style.setProperty("--my", y);
  }

  overlay.addEventListener("pointermove", handlePointerMove);

  return {
    setOverlayVisible(visible) {
      overlay.style.display = visible ? "grid" : "none";
      hud.classList.toggle("is-hidden", visible);
    },
    setText(text) {
      hud.textContent = text;
    },
    setGuide(text) {
      guide.textContent = text;
      guide.classList.toggle("is-visible", Boolean(text));
    },
    setGuideVisible(visible) {
      guide.classList.toggle(
        "is-visible",
        visible && guide.textContent.length > 0,
      );
    },
    dispose() {
      overlay.removeEventListener("click", onEnter);
      overlay.removeEventListener("pointermove", handlePointerMove);
      overlay.remove();
      hud.remove();
      guide.remove();
    },
  };
}
