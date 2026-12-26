const $ = (id) => document.getElementById(id);

async function request(path, data, keepalive = false) {
  const response = await fetch("/api/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          keepalive,
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || "Please try again."), {
      status: response.status,
    });
  return result;
}

// Keep signed-in data in memory. Only unsent changes need a durable local copy.
// A different user never reads or uploads that queue.
function accountStore(owner, changed) {
  const prefix = "ugar-pending:" + owner + ":";
  const records = new Map(),
    versions = new Map(),
    queue = new Map();
  let cursor = 0,
    running,
    timer,
    stopped = false,
    ready = false;
  const status = (text) => {
    $("syncLabel").textContent = text;
    $("syncInfo").textContent = text;
    $("accountButton").title = text;
    $("accountButton").classList.toggle("waiting", text !== "Synced");
  };
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) {
      const edit = JSON.parse(localStorage.getItem(key));
      queue.set(edit.k, edit);
      if (edit.value !== null) records.set(edit.k, edit.value);
    }
  }
  function store(edit) {
    localStorage.setItem(prefix + edit.k, JSON.stringify(edit));
    queue.set(edit.k, edit);
  }
  function schedule() {
    status("Syncing…");
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 350);
  }
  function write(k, value) {
    if (stopped) throw Error("Sign in again");
    const copy = structuredClone(value);
    const edit = {
      k,
      value: copy,
      base: queue.get(k)?.base ?? versions.get(k) ?? 0,
    };
    store(edit);
    if (copy === null) records.delete(k);
    else records.set(k, copy);
    schedule();
  }
  async function exchange(background) {
    const edits = [];
    let size = 0;
    for (const edit of queue.values()) {
      const bytes = new Blob([JSON.stringify(edit)]).size;
      if (edits.length >= 400 || (edits.length && size + bytes > 5000000))
        break;
      size += bytes;
      edits.push(edit);
    }
    if (background && !edits.length) return true;
    const result = await request(
      "sync",
      { owner, since: cursor, edits },
      background && size < 59000,
    );
    const sent = new Map(edits.map((e) => [e.k, e]));
    const incoming = [];
    for (const { k, rev, value } of result.changes) {
      cursor = Math.max(rev, cursor);
      versions.set(k, rev);
      const pending = queue.get(k);
      if (pending && pending !== sent.get(k)) {
        if (sent.has(k)) store({ ...pending, base: rev });
        continue;
      }
      if (JSON.stringify(records.get(k) ?? null) !== JSON.stringify(value)) {
        if (value === null) records.delete(k);
        else records.set(k, value);
        incoming.push(k);
      }
    }
    for (const edit of edits) {
      if (queue.get(edit.k) !== edit) continue;
      const key = prefix + edit.k;
      if (localStorage.getItem(key) === JSON.stringify(edit))
        localStorage.removeItem(key);
      queue.delete(edit.k);
    }
    if (result.conflicts.some((k) => /^(draft|note|story):/.test(k))) {
      $("conflict").hidden = false;
      const saved = JSON.parse(
        localStorage.getItem("ugar-conflict:" + owner) || "[]",
      );
      saved.push(...edits.filter((e) => result.conflicts.includes(e.k)));
      localStorage.setItem("ugar-conflict:" + owner, JSON.stringify(saved));
      $("accountError").textContent =
        "Another device changed the same item. The server version was kept. Download your local edits here.";
    }
    if (ready && incoming.length) changed(incoming);
    if (queue.size) schedule();
    else status($("conflict").hidden ? "Synced" : "Review edits");
    return true;
  }
  function sync(background = false) {
    if (stopped) return Promise.resolve(false);
    if (running) return running;
    running = exchange(background)
      .catch((error) => {
        if (error.status === 401) {
          stopped = true;
          status("Sign in again");
          $("expired").hidden = false;
        } else status(error.status ? error.message : "Offline · Retrying");
        return false;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }
  return {
    async start() {
      $("conflict").hidden = !localStorage.getItem("ugar-conflict:" + owner);
      $("conflict").onclick = () => {
        const link = document.createElement("a");
        link.download = "local-edits.json";
        link.href = URL.createObjectURL(
          new Blob([localStorage.getItem("ugar-conflict:" + owner)], {
            type: "application/json",
          }),
        );
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        $("conflict").hidden = true;
        localStorage.removeItem("ugar-conflict:" + owner);
        $("accountError").textContent = "";
        status(queue.size ? "Syncing…" : "Synced");
      };
      const ok = await sync();
      ready = true;
      setInterval(() => {
        if (!document.hidden) sync();
      }, 4000);
      window.addEventListener("online", () => sync());
      window.addEventListener("focus", () => sync());
      window.addEventListener("pagehide", () => sync(true));
      document.addEventListener("visibilitychange", () =>
        sync(document.hidden),
      );
      return ok;
    },
    async logout() {
      if (!stopped) {
        if (!(await sync()) || queue.size)
          throw Error("Finish syncing before signing out.");
        await request("logout", { owner });
      }
      stopped = true;
      location.reload();
    },
    async get(keys) {
      return structuredClone(
        Object.fromEntries(
          keys ? keys.map((k) => [k, records.get(k)]) : records,
        ),
      );
    },
    async set(values) {
      const entries = Object.entries(values);
      if (entries.length === 1) return write(...entries[0]);
      const previous = new Map();
      try {
        for (const [k, v] of entries) {
          previous.set(k, {
            edit: queue.get(k),
            record: records.get(k),
            raw: localStorage.getItem(prefix + k),
          });
          write(k, v);
        }
      } catch (e) {
        for (const [k, { edit, record, raw }] of [...previous].reverse()) {
          if (raw === null) localStorage.removeItem(prefix + k);
          else localStorage.setItem(prefix + k, raw);
          if (edit) queue.set(k, edit);
          else queue.delete(k);
          if (record !== undefined) records.set(k, record);
          else records.delete(k);
        }
        throw e;
      }
    },
    async remove(k) {
      write(k, null);
    },
  };
}

export function cloud(guest, changed) {
  let account,
    user,
    canRead = false;
  const store = {
    get: (key) => (account || guest).get(key),
    set: (values) => (account || guest).set(values),
    remove: (k) => (account || guest).remove(k),
  };
  async function start() {
    if (__READMARK_LOCAL_KEY__ !== null) return;
    $("authForm").onsubmit = (e) => e.preventDefault();
    $("accountButton").hidden = false;
    $("accountButton").onclick = () => $("accountPanel").showModal();
    $("expired").onclick = () => location.reload();
    let session;
    try {
      session = await request("session");
    } catch (error) {
      $("accountError").textContent =
        error.status === 403
          ? error.message
          : "Could not reach the account service. Reload to reconnect.";
      $("authForm").hidden = true;
      $("syncLabel").textContent = error.status === 403 ? "Guest" : "Offline";
      return;
    }
    user = session.user;
    if (user) {
      account = accountStore(user.id, changed);
      $("authForm").hidden = true;
      $("profile").hidden = false;
      $("accountTitle").textContent = user.name;
      if (user.provider === "tailscale") {
        $("logout").hidden = true;
        $("profileHint").textContent =
          "Signed in through Tailscale. Use the same Tailscale account on another device to pick up where you left off.";
      }
      $("accountButton").setAttribute("aria-label", "Account");
      $("syncLabel").textContent = "Syncing…";
      $("backupInfo").textContent =
        "Your library syncs with your account. Download a separate backup at any time.";
      canRead = session.recognition;
      $("recognitionOption").hidden = !canRead;
      $("recognitionInfo").hidden = canRead;
      const preference = "ugar-ink:" + user.id;
      $("recognition").checked = localStorage.getItem(preference) === "yes";
      $("recognition").onchange = () =>
        localStorage.setItem(
          preference,
          $("recognition").checked ? "yes" : "no",
        );
      $("logout").onclick = async () => {
        try {
          await account.logout();
        } catch (e) {
          $("accountError").textContent = e.message;
        }
      };
      await account.start();
      return;
    }
    let signup = false,
      challenge,
      busy = false;
    function step(register, id) {
      signup = register;
      challenge = id;
      const enteringEmail = signup && !id;
      $("accountTitle").textContent = id
        ? "Check your email"
        : signup
          ? "Create account"
          : "Sign in";
      $("authSubmit").textContent = id
        ? "Verify & create"
        : signup
          ? "Send code"
          : "Sign in";
      $("toggleAuth").textContent = signup
        ? "I already have an account"
        : "Create account";
      $("emailStep").hidden = $("authEmail").disabled = !signup;
      $("authEmail").readOnly = !!id;
      $("codeStep").hidden = $("authCode").disabled = !id;
      $("authCode").value = "";
      $("changeEmail").hidden = $("resendCode").hidden = !id;
      $("credentials").hidden =
        $("authName").disabled =
        $("authPassword").disabled =
          enteringEmail;
      $("authPassword").minLength = signup ? 15 : 12;
      $("authPassword").placeholder = signup
        ? "At least 15 characters"
        : "At least 12 characters";
      $("authPassword").autocomplete = signup
        ? "new-password"
        : "current-password";
      $("codeInfo").textContent = id
        ? "Enter the code from your email within 10 minutes."
        : session.registration
          ? "We’ll send you a one-time code."
          : "Registration is temporarily unavailable. Please try again later.";
      $("accountError").textContent = "";
      $("moveGuest").hidden = !id;
      $("authSubmit").disabled = signup && !session.registration;
      (id ? $("authCode") : signup ? $("authEmail") : $("authName")).focus();
    }
    $("accountPanel").addEventListener("close", () => {
      $("authPassword").value = "";
      $("authCode").value = "";
    });
    $("toggleAuth").onclick = () => {
      $("authPassword").value = "";
      step(!signup);
    };
    $("changeEmail").onclick = () => step(true);
    $("resendCode").onclick = () => submit(true);
    $("authForm").onsubmit = (e) => {
      e.preventDefault();
      submit(false);
    };
    async function submit(resend) {
      if (busy) return;
      busy = true;
      $("accountError").textContent = "";
      const controls = [
        "authSubmit",
        "toggleAuth",
        "changeEmail",
        "resendCode",
      ];
      for (const id of controls) $(id).disabled = true;
      try {
        if (signup && (!challenge || resend)) {
          const email = $("authEmail");
          email.readOnly = true;
          const data = await request("email-code", { email: email.value });
          step(true, data.challenge);
          if (resend)
            $("codeInfo").textContent =
              "New code sent. Use the latest email within 10 minutes.";
          return;
        }
        const data = await request(signup ? "register" : "login", {
          username: $("authName").value,
          password: $("authPassword").value,
          ...(signup ? { challenge, code: $("authCode").value } : {}),
        });
        if (signup && $("moveData").checked) {
          const local = await guest.get(null);
          for (const [k, value] of Object.entries(local)) {
            localStorage.setItem(
              "ugar-pending:" + data.user.id + ":" + k,
              JSON.stringify({ k, value, base: 0 }),
            );
            await guest.remove(k);
          }
        }
        location.reload();
      } catch (error) {
        $("accountError").textContent = error.message;
      } finally {
        busy = false;
        $("authEmail").readOnly = !!challenge;
        for (const id of controls) $(id).disabled = false;
      }
    }
  }
  async function recognize(strokes) {
    if (!canRead || !$("recognition").checked) return;
    return (await request("recognize", { owner: user.id, strokes })).text;
  }
  return {
    start,
    store,
    recognize,
    get signedIn() {
      return !!account;
    },
  };
}
