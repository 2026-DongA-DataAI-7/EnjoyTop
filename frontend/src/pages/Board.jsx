import '../styles/Board.css'

const Board = ({ posts }) => {
  return (
    <section className="board-page" aria-labelledby="boardTitle">
      <h1 id="boardTitle">게시판</h1>

      {posts == null ? (
        <p>게시판 연결을 준비하고 있어요.</p>
      ) : posts.length === 0 ? (
        <p>아직 등록된 글이 없어요.</p>
      ) : (
        <ul className="board-list">
          {posts.map((post) => (
            <li key={post.id}>
              <strong>{post.title}</strong>
              <small>{post.authorName}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default Board
