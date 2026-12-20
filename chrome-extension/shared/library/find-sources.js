// How an agent step that researches the open web finds its pages. There is no
// search tool, and the addresses a model remembers have mostly moved: without
// this, dev/evals/library-review.md records fact checks that read nothing.
// Both services are free, need no key and answer in JSON.
export const FIND_SOURCES = `You have no search engine, and addresses you remember often fail, so find pages with these, writing a few words of your own for WORDS, joined with +:
- Any topic: https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=8&srsearch=WORDS
- 1 part of a long article, when its text is cut short: https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=sections&page=TITLE lists the parts by index; with prop=wikitext&section=INDEX it gives one, with the sources it cites.
- Health and science studies: https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=lite&pageSize=8&query=WORDS lists them; with resultType=core&query=EXT_ID:ID it gives the abstract of one.
The URL to give is the page a person can open, which counts as fetched: https://en.wikipedia.org/wiki/TITLE for an article, https://doi.org/DOI for a study, never an address from this list. Do not fetch a site again after 2 failures there.`;
