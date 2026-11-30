 

 

 
 


 
 

 
/* =====================================================
   MOVIEMATE - FINAL JAVASCRIPT
   WATCHMODE + OMDb + MDBLIST
===================================================== */

// 1. API KEYS

const WATCHMODE_API_KEY = "RgUcYUedfzAXNHxV0TOqV9GjJwjzdgGTR4F8w4uS";
const OMDB_API_KEY = "2f5f8f19";
const MDBLIST_API_KEY = "vsl68h45yvy395gsjp33wcyht";

// 2. API URLS

const WATCHMODE_URL = "https://api.watchmode.com/v1";
const OMDB_URL = "https://www.omdbapi.com/";
const MDBLIST_URL = "https://api.mdblist.com";

const REGION = "IN";

const PLACEHOLDER =
    "https://placehold.co/300x450/20202b/ffffff?text=No+Poster";

// 3. GLOBAL VARIABLES

let allMovies = [];
let currentPage = 1;
let isLoading = false;

const ratingCache = new Map();
const providerCache = new Map();

const movieContainer =
    document.getElementById("movieContainer");

const statusText =
    document.getElementById("status");

const searchInput =
    document.getElementById("searchInput");

const searchBtn =
    document.getElementById("searchBtn");

const loadMoreBtn =
    document.getElementById("loadMoreBtn");

const movieCount =
    document.getElementById("movieCount");

const genreFilter =
    document.getElementById("genreFilter");

const sortFilter =
    document.getElementById("sortFilter");

// 4. GENERAL API REQUEST

async function fetchJSON(url) {

    const response = await fetch(url);

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Invalid API response.");
    }

    if (!response.ok) {
        throw new Error(
            data.statusMessage ||
            data.error ||
            data.Error ||
            `HTTP ${response.status}`
        );
    }

    if (data.Response === "False") {
        throw new Error(data.Error || "Movie not found.");
    }

    if (data.error) {
        throw new Error(data.error);
    }

    return data;
}

// 5. WATCHMODE URL

function watchmodeURL(endpoint, params = {}) {

    const url = new URL(
        WATCHMODE_URL + "/" + endpoint.replace(/^\/+/, "")
    );

    url.searchParams.set("apiKey", WATCHMODE_API_KEY);

    Object.entries(params).forEach(([key, value]) => {

        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, value);
        }

    });

    return url.toString();
}

// 6. NORMALIZE MOVIE DATA

function normalizeMovie(movie) {

    return {

        id: movie.id,

        name:
            movie.title ||
            movie.name ||
            "Unknown Movie",

        year: movie.year || "",

        imdb_id: movie.imdb_id || "",

        image_url:
            movie.image_url ||
            movie.poster ||
            "",

        genres:
            movie.genre_names ||
            movie.genres ||
            []

    };

}

// 7. LOAD MOVIES

async function loadMovies() {

    if (isLoading) return;

    isLoading = true;

    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = "Loading...";

    statusText.textContent = "Loading movies...";

    try {

        const url = watchmodeURL("list-titles/", {

            types: "movie",
            regions: REGION,
            page: currentPage,
            limit: 20

        });

        const data = await fetchJSON(url);

        const results = data.titles || [];

        if (!results.length) {

            statusText.textContent =
                "No movies available. Check Watchmode API access.";

            loadMoreBtn.style.display = "none";

            return;
        }

        const existingIds = new Set(
            allMovies.map(movie => movie.id)
        );

        const newMovies = results

            .map(normalizeMovie)

            .filter(movie =>
                movie.id && !existingIds.has(movie.id)
            );

        allMovies.push(...newMovies);

        currentPage++;

        movieCount.textContent = allMovies.length;

        renderMovies(newMovies);

        statusText.textContent =
            `Loaded ${allMovies.length} movies`;

        loadMoreBtn.style.display =
            data.total_pages &&
            currentPage > data.total_pages
                ? "none"
                : "inline-block";

    } catch (error) {

        statusText.textContent =
            "Watchmode Error: " + error.message;

        console.error("Watchmode:", error);

    } finally {

        isLoading = false;

        loadMoreBtn.disabled = false;

        loadMoreBtn.textContent = "Load More Movies";

    }

}

// 8. SEARCH MOVIES

async function searchMovies() {

    const query = searchInput.value.trim();

    if (!query) {

        statusText.textContent =
            "Please enter a movie name.";

        return;
    }

    movieContainer.innerHTML = "";

    allMovies = [];

    currentPage = 1;

    loadMoreBtn.style.display = "none";

    statusText.textContent = "Searching movies...";

    try {

        const url = watchmodeURL("search/", {

            search_field: "name",
            search_value: query,
            types: "movie"

        });

        const data = await fetchJSON(url);

        const results = data.title_results || [];

        const uniqueMovies = new Map();

        results.forEach(item => {

            const movie = normalizeMovie(item);

            if (movie.id) {
                uniqueMovies.set(movie.id, movie);
            }

        });

        allMovies = [...uniqueMovies.values()];

        movieCount.textContent = allMovies.length;

        if (!allMovies.length) {

            statusText.textContent =
                "No matching movies found.";

            return;
        }

        renderMovies(allMovies);

        statusText.textContent =
            `Found ${allMovies.length} movies`;

    } catch (error) {

        statusText.textContent =
            "Search Error: " + error.message;

        console.error(error);

    }

}

// 9. GET OMDb POSTER AND IMDb RATING

async function getOMDbData(movie) {

    const url = new URL(OMDB_URL);

    url.searchParams.set("apikey", OMDB_API_KEY);

    if (movie.imdb_id) {

        url.searchParams.set("i", movie.imdb_id);

    } else {

        url.searchParams.set("t", movie.name);

        if (movie.year) {
            url.searchParams.set("y", movie.year);
        }

    }

    const data = await fetchJSON(url.toString());

    return {

        imdbId: data.imdbID || movie.imdb_id,

        title: data.Title || movie.name,

        poster:
            data.Poster && data.Poster !== "N/A"
                ? data.Poster
                : PLACEHOLDER,

        imdb: data.imdbRating || "N/A",

        rottenBackup:
            (data.Ratings || []).find(
                item =>
                    item.Source === "Rotten Tomatoes"
            )?.Value || "N/A"

    };

}

// 10. GET MDBLIST RATINGS

async function getMDBListRatings(imdbId) {

    if (!imdbId) {

        return {
            rotten: "Not Available",
            metacritic: "N/A"
        };

    }

    const url =
        `${MDBLIST_URL}/imdb/movie/${encodeURIComponent(imdbId)}/` +
        `?apikey=${encodeURIComponent(MDBLIST_API_KEY)}`;

    const data = await fetchJSON(url);

    const ratings = Array.isArray(data.ratings)
        ? data.ratings
        : [];

    // Find Rotten Tomatoes rating

    const rotten = ratings.find(item => {

        const source = String(
            item.source || item.name || ""
        ).toLowerCase();

        return (
            source.includes("tomatoes") ||
            source.includes("rotten")
        );

    });

    // Find Metacritic rating

    const metacritic = ratings.find(item => {

        const source = String(
            item.source || item.name || ""
        ).toLowerCase();

        return source.includes("metacritic");

    });

    function ratingValue(item) {

        if (!item) return "Not Available";

        let value = item.value ?? item.rating;

        if (value === undefined || value === null) {
            return "Not Available";
        }

        if (
            typeof value === "number" &&
            value <= 10
        ) {
            return value * 10 + "%";
        }

        return String(value).includes("%")
            ? value
            : value + "%";

    }

    return {

        rotten: ratingValue(rotten),

        metacritic: ratingValue(metacritic)

    };

}

// 11. COMBINE ALL RATINGS

async function getMovieRatings(movie) {

    const cacheKey =
        movie.imdb_id ||
        `${movie.name}-${movie.year}`;

    if (ratingCache.has(cacheKey)) {
        return ratingCache.get(cacheKey);
    }

    // First get IMDb ID and poster from OMDb

    const omdb = await getOMDbData(movie);

    // Then get Rotten Tomatoes from MDBList

    let mdblist = {
        rotten: "Not Available",
        metacritic: "N/A"
    };

    try {

        mdblist = await getMDBListRatings(omdb.imdbId);

    } catch (error) {

        console.error(
            "MDBList error:",
            movie.name,
            error
        );

        // Use OMDb Rotten Tomatoes rating as backup

        if (omdb.rottenBackup !== "N/A") {

            mdblist.rotten = omdb.rottenBackup;

        }

    }

    const result = {

        title: omdb.title,

        poster: omdb.poster,

        imdb: omdb.imdb,

        rotten: mdblist.rotten,

        metacritic: mdblist.metacritic

    };

    ratingCache.set(cacheKey, result);

    return result;

}

// 12. GET STREAMING PLATFORMS

async function getStreaming(movieId) {

    if (providerCache.has(movieId)) {
        return providerCache.get(movieId);
    }

    const url = watchmodeURL(
        `title/${movieId}/sources/`,
        { regions: REGION }
    );

    const data = await fetchJSON(url);

    const sources = Array.isArray(data) ? data : [];

    const names = [

        ...new Set(

            sources

                .filter(source =>
                    !source.region ||
                    source.region === REGION
                )

                .map(source => source.name)

                .filter(Boolean)

        )

    ];

    providerCache.set(movieId, names);

    return names;

}

// 13. DISPLAY MOVIE CARDS

function renderMovies(movies) {

    movies.forEach(movie => {

        const card = document.createElement("article");

        card.className = "movie-card";

        // POSTER

        const poster = document.createElement("img");

        poster.src = movie.image_url || PLACEHOLDER;

        poster.alt = movie.name;

        poster.loading = "lazy";

        poster.onerror = () => {

            poster.src = PLACEHOLDER;

        };

        // MOVIE DETAILS

        const info = document.createElement("div");

        info.className = "movie-info";

        const title = document.createElement("h3");

        title.textContent = movie.name;

        const year = document.createElement("p");

        year.textContent =
            "Year: " + (movie.year || "N/A");

        const imdb = document.createElement("p");

        imdb.className = "imdb";

        imdb.textContent = "IMDb: Loading...";

        const rotten = document.createElement("p");

        rotten.className = "rotten";

        rotten.textContent =
            "Rotten Tomatoes: Loading...";

        const metacritic = document.createElement("p");

        metacritic.textContent =
            "Metacritic: Loading...";

        const providers = document.createElement("p");

        providers.className = "providers";

        providers.textContent =
            "Streaming: Loading...";

        // WATCHLIST BUTTON

        const actions = document.createElement("div");

        actions.className = "card-actions";

        const saveButton = document.createElement("button");

        saveButton.className = "save-btn";

        saveButton.textContent = "♡ Watchlist";

        saveButton.addEventListener("click", () => {

            saveToWatchlist(movie);

            saveButton.textContent = "♥ Saved";

        });

        actions.appendChild(saveButton);

        info.append(

            title,
            year,
            imdb,
            rotten,
            metacritic,
            providers,
            actions

        );

        card.append(poster, info);

        movieContainer.appendChild(card);

        // GET POSTER AND RATINGS

        getMovieRatings(movie)

            .then(result => {

                title.textContent = result.title;

                if (!movie.image_url) {
                    poster.src = result.poster;
                }

                imdb.textContent =
                    "IMDb: " + result.imdb;

                rotten.textContent =
                    "Rotten Tomatoes: " + result.rotten;

                metacritic.textContent =
                    "Metacritic: " + result.metacritic;

            })

            .catch(error => {

                imdb.textContent =
                    "IMDb: Unavailable";

                rotten.textContent =
                    "Rotten Tomatoes: Unavailable";

                console.error(
                    "Ratings error:",
                    movie.name,
                    error
                );

            });

        // GET STREAMING INFORMATION

        getStreaming(movie.id)

            .then(names => {

                providers.textContent = names.length

                    ? "Available on: " + names.join(", ")

                    : "No Indian streaming listings found.";

            })

            .catch(error => {

                providers.textContent =
                    "Streaming: Unavailable";

                console.error(
                    "Streaming error:",
                    movie.name,
                    error
                );

            });

    });

}

// 14. WATCHLIST

function getWatchlist() {

    try {

        return JSON.parse(

            localStorage.getItem("moviemateWatchlist") || "[]"

        );

    } catch {

        return [];

    }

}

function saveToWatchlist(movie) {

    const watchlist = getWatchlist();

    if (
        watchlist.some(item => item.id === movie.id)
    ) {
        return;
    }

    watchlist.push(movie);

    localStorage.setItem(

        "moviemateWatchlist",

        JSON.stringify(watchlist)

    );

    displayWatchlist();

}

// 15. DISPLAY WATCHLIST

function displayWatchlist() {

    const container =
        document.getElementById("watchlistContainer");

    if (!container) return;

    container.innerHTML = "";

    getWatchlist().forEach(movie => {

        const card = document.createElement("div");

        card.className = "movie-card";

        const image = document.createElement("img");

        image.src = movie.image_url || PLACEHOLDER;

        image.alt = movie.name;

        const info = document.createElement("div");

        info.className = "movie-info";

        const title = document.createElement("h3");

        title.textContent = movie.name;

        const remove = document.createElement("button");

        remove.textContent = "Remove";

        remove.addEventListener("click", () => {

            const updated = getWatchlist().filter(
                item => item.id !== movie.id
            );

            localStorage.setItem(
                "moviemateWatchlist",
                JSON.stringify(updated)
            );

            displayWatchlist();

        });

        info.append(title, remove);

        card.append(image, info);

        container.appendChild(card);

    });

}

// 16. FILTER AND SORT

function filterMovies() {

    const genre = genreFilter.value;

    const sort = sortFilter.value;

    let filtered = [...allMovies];

    if (genre !== "all") {

        filtered = filtered.filter(movie => {

            const genres = movie.genres || [];

            const text = Array.isArray(genres)
                ? genres.join(" ").toLowerCase()
                : String(genres).toLowerCase();

            return text.includes(genre.toLowerCase());

        });

    }

    if (sort === "title") {

        filtered.sort((a, b) =>
            a.name.localeCompare(b.name)
        );

    } else if (sort === "year") {

        filtered.sort((a, b) =>
            (b.year || 0) - (a.year || 0)
        );

    }

    movieContainer.innerHTML = "";

    renderMovies(filtered);

    statusText.textContent =
        `Showing ${filtered.length} movies`;

}

// 17. EVENT LISTENERS

searchBtn.addEventListener(
    "click",
    searchMovies
);

searchInput.addEventListener(
    "keydown",
    event => {

        if (event.key === "Enter") {
            searchMovies();
        }

    }
);

loadMoreBtn.addEventListener(
    "click",
    loadMovies
);

genreFilter.addEventListener(
    "change",
    filterMovies
);

sortFilter.addEventListener(
    "change",
    filterMovies
);

// 18. START MOVIEMATE

displayWatchlist();

loadMovies();

// =====================================================
// END OF MOVIEMATE
// =====================================================
