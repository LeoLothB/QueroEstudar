const logoutLink = document.querySelector(".logout-link");

if (logoutLink) {
  logoutLink.addEventListener("click", () => {
    sessionStorage.removeItem("queroestudar.token");
    sessionStorage.removeItem("queroestudar.logged-user");
    localStorage.removeItem("queroestudar.logged-user");
  });
}
