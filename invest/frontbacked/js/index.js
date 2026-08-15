import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

// Initialize Firebase (replace with your Firebase config)
const firebaseConfig = {
  apiKey: "AIzaSyBPXNTzV8DY81zW9YufL2cj8annlIqFEvY",
  authDomain: "paybulous.firebaseapp.com",
  projectId: "paybulous",
  storageBucket: "paybulous.firebasestorage.app",
  messagingSenderId: "629887426598",
  appId: "1:629887426598:web:6ab43fd245238b79db46e7",
  measurementId: "G-306TRERQ7B"
};

let app;
if (!getApps().length) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApps()[0];
}

const auth = getAuth(app);

function reExecuteScripts(container) {
    const scripts = container.querySelectorAll("script");

    scripts.forEach(oldScript => {
        if (oldScript.src) {
            // Re-execute external scripts by creating new script tags
            const newScript = document.createElement("script");
            [...oldScript.attributes].forEach(attr => {
                newScript.setAttribute(attr.name, attr.value);
            });
            newScript.src = oldScript.src;
            oldScript.replaceWith(newScript);
        } else {
            // Inline script: wrap in function scope to avoid redeclaration errors
            try {
                const wrapped = new Function(oldScript.textContent);
                wrapped();
            } catch (err) {
                console.warn("Failed to re-execute inline script:", err);
            }
        }
    });
}

function simulateLoadEvents() {
    try {
        if (document.readyState === "complete") {
            // Re-trigger as if DOM was parsed and everything is loaded
            document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true, cancelable: true }));
            document.dispatchEvent(new Event("readystatechange"));
            window.dispatchEvent(new Event("load"));
        } else if (document.readyState === "interactive") {
            document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true, cancelable: true }));
            document.dispatchEvent(new Event("readystatechange"));
        } else {
            // Simulate the whole chain
            document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true, cancelable: true }));
            document.dispatchEvent(new Event("readystatechange"));
            Object.defineProperty(document, "readyState", { value: "complete", configurable: true });
            document.dispatchEvent(new Event("readystatechange"));
            window.dispatchEvent(new Event("load"));
        }
    } catch (e) {
        const fallback = (type, target) => {
            const evt = document.createEvent("Event");
            evt.initEvent(type, true, true);
            target.dispatchEvent(evt);
        };

        fallback("DOMContentLoaded", document);
        fallback("readystatechange", document);
        fallback("load", window);
    }
}

let previousETag = null;
let previousLastModified = null;
let initialCheckDone = false;

function startAutoUpdateChecker(interval) {
    async function checkLoop() {
        try {
            const response = await fetch(window.location.href, {
                method: "HEAD",
                cache: "no-cache"
            });

            const currentETag = response.headers.get("ETag");
            const currentLastModified = response.headers.get("Last-Modified");

            const changed =
                initialCheckDone &&
                (
                    (currentETag && currentETag !== previousETag) ||
                    (currentLastModified && currentLastModified !== previousLastModified)
                );

            if (changed) {
                console.log("Page updated on server. Reloading content...");
                previousETag = currentETag;
                previousLastModified = currentLastModified;

                document.location.reload()/*

                const fullPageResponse = await fetch(window.location.href, {
                    method: "GET",
                    cache: "no-cache"
                });

                const htmlText = await fullPageResponse.text();
                const parser = new DOMParser();
                const newDoc = parser.parseFromString(htmlText, "text/html");

                document.body.innerHTML = newDoc.body.innerHTML;
                document.location.reload()
                
                //reExecuteScripts(document.body);
                simulateLoadEvents();
                //renderPage(document);*/
            } else if (!initialCheckDone) {
                previousETag = currentETag;
                previousLastModified = currentLastModified;
                initialCheckDone = true;
            }
        } catch (err) {
            console.warn("Failed to check for page update:", err);
        }

        setTimeout(checkLoop, interval);
    }

    setTimeout(checkLoop, interval);
}

function handlePreloader(element) {
    element.style.transition = 'opacity 0.5s ease';
    // Hide the preloader 1 second (1000 milliseconds) after DOM content is loaded
    setTimeout(function () {
        element.style.opacity = '0';
        setTimeout(function () {
            element.style.display = 'none';
        }, 500); // .5 seconds for the fade-out transition
    }, 1000); // 1 second delay before starting the fade-out effect
}

function handleSignUpForm(element) {
    element.addEventListener("submit", (e) => {
        e.preventDefault();

        const inputs = element.querySelectorAll("input")

        inputs.forEach(input => {
            const classList = input.classList.value.split(" ")[0];
            console.log("cls", classList)
        })

        alert("Caught you!!!")
    })
}

function handleSignInForm(element) {
    element.addEventListener("submit", (e) => {
        e.preventDefault();
        alert("Caught you!!!")
    })
}

function handleHideIfAuth(element) {
    element.style.display = "none";
}

function handleHideIfNoAuth(element) {
    element.style.display = "none";
}

function renderPage(pageDoc) {

    const elements = pageDoc.querySelectorAll(".frontbacked");

    const signInGroups = []

    elements.forEach(element => {
        const classList = element.classList.value.split("frontbacked");
        const commands = classList[0].split(" ").map(c => c.trim()).filter(c => c.length > 0)
        const otherClasses = classList.length > 1? classList[1].split(" ").map(c => c.trim()).filter(c => c.length > 0) : []
        console.log("classList", commands, " | ", otherClasses)

        // =================== preloader js  ================== //
        if(commands.includes("preloader")) handlePreloader(element)
        // =================== preloader js end  ================== //

        if(commands.includes("hide-if-auth")) {
            handleHideIfAuth(element)

        } else if(commands.includes("hide-if-no-auth")) {
            handleHideIfNoAuth(element)
        }
        
        if(commands.includes("sign-up-form")) handleSignUpForm(element)

        if(commands.includes("sign-in-form")) handleSignInForm(element)

        /*
        if (visibilityAttr && visibilityAttr.includes("hide-if-auth")) {
            element.style.display = "none";
        }*/
    });/*

    const elements = pageDoc.querySelectorAll("[data-frontbacked-visibility]");

    elements.forEach(element => {
        const visibilityAttr = element.getAttribute("data-frontbacked-visibility");
        if (visibilityAttr && visibilityAttr.includes("hide-if-auth")) {
            element.style.display = "none";
        }
    });*/
}

document.addEventListener("DOMContentLoaded", function () {
    renderPage(document);
    startAutoUpdateChecker(200);
});