// SolKnow 侧边栏定义（手动维护）：导出 DefaultTheme.Sidebar 供 config.ts 使用。
import type { DefaultTheme } from 'vitepress';

type SidebarItem = DefaultTheme.SidebarItem;

const algo: SidebarItem[] = [
  {
    "text": "SolKnow 知识库导览",
    "link": "/docs/intro"
  },
  {
    "text": "算法竞赛",
    "collapsed": true,
    "link": "/docs/cp/index",
    "items": [
      {
        "text": "算法竞赛训练指南",
        "link": "/docs/cp/training-guide"
      },
      {
        "text": "竞赛代码模板",
        "link": "/docs/cp/templates"
      },
      {
        "text": "竞赛策略与工程化模版",
        "link": "/docs/cp/strategy-and-templates"
      },
      {
        "text": "在线评测平台",
        "collapsed": true,
        "items": [
          {
            "text": "Codeforces",
            "link": "/docs/cp/codeforces"
          },
          {
            "text": "AtCoder",
            "link": "/docs/cp/atcoder"
          },
          {
            "text": "洛谷",
            "link": "/docs/cp/luogu"
          },
          {
            "text": "LeetCode",
            "link": "/docs/cp/leetcode"
          }
        ]
      }
    ]
  },
  {
    "text": "基础算法",
    "collapsed": true,
    "link": "/docs/basic/index",
    "items": [
      {
        "text": "C++ 高速 I/O 技巧 (Fast I/O)",
        "link": "/docs/basic/io"
      },
      {
        "text": "算法复杂度分析 (Complexity Analysis)",
        "link": "/docs/basic/complexity"
      },
      {
        "text": "二分与三分算法 (Binary & Ternary Search)",
        "link": "/docs/basic/binary-search"
      },
      {
        "text": "分治理论与复杂度收敛 (Divide and Conquer)",
        "link": "/docs/basic/divide-and-conquer"
      },
      {
        "text": "排序优化与稳定性分析 (Sorting & Stability)",
        "link": "/docs/basic/sorting"
      },
      {
        "text": "前缀和与差分 (Prefix Sum & Difference)",
        "link": "/docs/basic/prefix-sum"
      },
      {
        "text": "离散化技巧 (Discretization)",
        "link": "/docs/basic/discretization"
      },
      {
        "text": "贪心策略与证明 (Greedy Strategy & Proofs)",
        "link": "/docs/basic/greedy"
      },
      {
        "text": "双指针技巧与单调性分析 (Two Pointers)",
        "link": "/docs/basic/two-pointers"
      }
    ]
  },
  {
    "text": "搜索与启发式算法",
    "collapsed": true,
    "link": "/docs/search/index",
    "items": [
      {
        "text": "搜索算法精要：从启发式搜索到 A* 与 IDA*",
        "link": "/docs/search/heuristic-search"
      }
    ]
  },
  {
    "text": "数据结构",
    "collapsed": true,
    "link": "/docs/ds/index",
    "items": [
      {
        "text": "STL",
        "collapsed": true,
        "link": "/docs/ds/stl/index",
        "items": [
          {
            "text": "Map-set",
            "link": "/docs/ds/stl/map-set"
          }
        ]
      },
      {
        "text": "堆与优先队列 (Heap)",
        "link": "/docs/ds/heap"
      },
      {
        "text": "单调栈与单调队列 (Monotonic Stack & Queue)",
        "link": "/docs/ds/monotonic"
      },
      {
        "text": "字典树 (Trie)",
        "link": "/docs/ds/trie"
      },
      {
        "text": "树状数组 (Fenwick Tree / BIT)",
        "link": "/docs/ds/fenwick"
      },
      {
        "text": "线段树 (Segment Tree)",
        "link": "/docs/ds/segtree"
      },
      {
        "text": "平衡树 (Balanced Tree)",
        "link": "/docs/ds/balanced-tree"
      },
      {
        "text": "可持久化数据结构 (Persistent Structures)",
        "link": "/docs/ds/persistent-structure"
      },
      {
        "text": "并查集 (Disjoint Set Union)",
        "link": "/docs/ds/dsu"
      },
      {
        "text": "ST 表 (Sparse Table)",
        "link": "/docs/ds/st"
      },
      {
        "text": "扫描线技巧 (Scanning Line)",
        "link": "/docs/ds/scanning-line"
      }
    ]
  },
  {
    "text": "图论",
    "collapsed": true,
    "link": "/docs/graph/index",
    "items": [
      {
        "text": "图的存储与状态建模",
        "link": "/docs/graph/representation"
      },
      {
        "text": "图的遍历与基础搜索",
        "link": "/docs/graph/traversal"
      },
      {
        "text": "最短路理论体系：松弛、对偶与代数拓扑证明",
        "link": "/docs/graph/shortest-path"
      },
      {
        "text": "最小生成树：贪心理论、重构树与连通性一致性证明",
        "link": "/docs/graph/mst"
      },
      {
        "text": "拓扑排序与依赖建模",
        "link": "/docs/graph/topo-sort"
      },
      {
        "text": "Tarjan 算法：连通性、双连通分量与 2-SAT",
        "link": "/docs/graph/tarjan"
      },
      {
        "text": "2-SAT 问题",
        "link": "/docs/graph/sat"
      },
      {
        "text": "网络流深度理论：对偶性、收敛性与建模进阶",
        "link": "/docs/graph/network-flow"
      },
      {
        "text": "二分图匹配：博弈论、匹配定理与对偶性证明",
        "link": "/docs/graph/bipartite-matching"
      }
    ]
  },
  {
    "text": "动态规划",
    "collapsed": true,
    "link": "/docs/dp/index",
    "items": [
      {
        "text": "线性 DP",
        "link": "/docs/dp/linear-dp"
      },
      {
        "text": "背包问题",
        "link": "/docs/dp/knapsack"
      },
      {
        "text": "区间 DP",
        "link": "/docs/dp/range-dp"
      },
      {
        "text": "树形 DP",
        "link": "/docs/dp/tree-dp"
      },
      {
        "text": "数位 DP",
        "link": "/docs/dp/digit-dp"
      },
      {
        "text": "插头 DP",
        "link": "/docs/dp/plug-dp"
      },
      {
        "text": "状压 DP",
        "link": "/docs/dp/state-compression-dp"
      },
      {
        "text": "DP 优化技术",
        "link": "/docs/dp/optimization"
      }
    ]
  },
  {
    "text": "字符串",
    "collapsed": true,
    "link": "/docs/string/index",
    "items": [
      {
        "text": "KMP 算法与周期理论",
        "link": "/docs/string/kmp"
      },
      {
        "text": "字符串哈希与随机化",
        "link": "/docs/string/hashing"
      },
      {
        "text": "Manacher 算法",
        "link": "/docs/string/manacher"
      },
      {
        "text": "AC 自动机与多模式匹配",
        "link": "/docs/string/ac-automaton"
      },
      {
        "text": "后缀结构：SAM 与 SA",
        "link": "/docs/string/suffix-structure"
      }
    ]
  },
  {
    "text": "计算几何",
    "collapsed": true,
    "link": "/docs/geometry/index",
    "items": [
      {
        "text": "凸包算法 (Convex Hull)",
        "link": "/docs/geometry/convex-hull"
      },
      {
        "text": "旋转卡壳 (Rotating Calipers)",
        "link": "/docs/geometry/rotating-calipers"
      },
      {
        "text": "半平面交 (Half-plane Intersection)",
        "link": "/docs/geometry/half-plane-intersection"
      },
      {
        "text": "扫描线技巧 (Scanning Line)",
        "link": "/docs/geometry/scanning-line"
      }
    ]
  }
];

const math: SidebarItem[] = [
  {
    "text": "学术数学总览",
    "link": "/docs/academic-math/index"
  },
  {
    "text": "数学知识体系",
    "collapsed": true,
    "items": [
      {
        "text": "数学专题 (Advanced Topics)",
        "collapsed": true,
        "items": [
          {
            "text": "从因式分解到艾森斯坦判别法",
            "link": "/docs/academic-math/special/factorization-eisenstein"
          },
          {
            "text": "从韦达定理到牛顿公式",
            "link": "/docs/academic-math/special/vieta-newton"
          },
          {
            "text": "从排列组合到 Burnside 引理",
            "link": "/docs/academic-math/special/combinatorics-burnside"
          }
        ]
      },
      {
        "text": "数学竞赛 (Olympiad)",
        "collapsed": true,
        "items": [
          {
            "text": "小学奥数",
            "collapsed": true,
            "link": "/docs/academic-math/competition/elementary/index",
            "items": [
              {
                "text": "奥数数论全景：从整除到余数",
                "link": "/docs/academic-math/competition/elementary/number-theory"
              },
              {
                "text": "奥数计数与组合：分类、分步与构造",
                "link": "/docs/academic-math/competition/elementary/counting"
              },
              {
                "text": "奥数逻辑推理：列表、假设与排除",
                "link": "/docs/academic-math/competition/elementary/logic"
              },
              {
                "text": "奥数几何：面积法与比例法",
                "link": "/docs/academic-math/competition/elementary/geometry"
              },
              {
                "text": "奥数代数：巧算、数列与裂项",
                "link": "/docs/academic-math/competition/elementary/algebra"
              },
              {
                "text": "奥数应用题：数学建模的艺术",
                "link": "/docs/academic-math/competition/elementary/word-problems"
              },
              {
                "text": "小学奥数：数阵与最值",
                "link": "/docs/academic-math/competition/elementary/number-arrangement-and-extremes"
              }
            ]
          },
          {
            "text": "初中数学竞赛",
            "collapsed": true,
            "link": "/docs/academic-math/competition/junior/index",
            "items": [
              {
                "text": "竞赛代数：高阶恒等变形与根式",
                "link": "/docs/academic-math/competition/junior/algebra-skills"
              },
              {
                "text": "竞赛几何：四点共圆、方幂与圆中比例",
                "link": "/docs/academic-math/competition/junior/circle-geometry"
              },
              {
                "text": "竞赛几何：面积法与相似构造",
                "link": "/docs/academic-math/competition/junior/geometry-area-method"
              },
              {
                "text": "竞赛几何：平移对称与最短路径构造",
                "link": "/docs/academic-math/competition/junior/transform-and-shortest-path"
              },
              {
                "text": "竞赛数论：整除、同余与不定方程",
                "link": "/docs/academic-math/competition/junior/number-theory-basic"
              },
              {
                "text": "竞赛组合：计数、抽屉与构造",
                "link": "/docs/academic-math/competition/junior/combinatorics"
              },
              {
                "text": "初中竞赛组合：不变量与染色构造",
                "link": "/docs/academic-math/competition/junior/invariant-and-coloring"
              },
              {
                "text": "竞赛专题：不等式与函数方程",
                "link": "/docs/academic-math/competition/junior/inequalities-and-equations"
              }
            ]
          },
          {
            "text": "高中数学竞赛",
            "collapsed": true,
            "link": "/docs/academic-math/competition/senior/index",
            "items": [
              {
                "text": "竞赛代数：经典不等式与函数方程",
                "link": "/docs/academic-math/competition/senior/inequalities"
              },
              {
                "text": "竞赛代数：多项式与代数方程",
                "link": "/docs/academic-math/competition/senior/polynomials-and-equations"
              },
              {
                "text": "竞赛代数：递推、函数迭代与不动点",
                "link": "/docs/academic-math/competition/senior/recurrence-and-fixed-points"
              },
              {
                "text": "竞赛代数：三角与复数方法",
                "link": "/docs/academic-math/competition/senior/trigonometry-and-complex"
              },
              {
                "text": "竞赛几何：近代几何定理与证明",
                "link": "/docs/academic-math/competition/senior/geometry-theorems"
              },
              {
                "text": "竞赛数论：原根、剩余与构造",
                "link": "/docs/academic-math/competition/senior/number-theory-advanced"
              },
              {
                "text": "竞赛组合：母函数、图论与递推",
                "link": "/docs/academic-math/competition/senior/combinatorics-advanced"
              }
            ]
          }
        ]
      },
      {
        "text": "基础教育 (K-12)",
        "collapsed": true,
        "items": [
          {
            "text": "小学数学",
            "collapsed": true,
            "link": "/docs/academic-math/elementary/index",
            "items": [
              {
                "text": "算术基础 (Arithmetic)",
                "link": "/docs/academic-math/elementary/arithmetic"
              },
              {
                "text": "基础几何 (Geometry)",
                "link": "/docs/academic-math/elementary/geometry-basic"
              },
              {
                "text": "分数与小数 (Fractions)",
                "link": "/docs/academic-math/elementary/fractions"
              },
              {
                "text": "组合初步 (Preliminary Combinatorics)",
                "link": "/docs/academic-math/elementary/combinatorics"
              },
              {
                "text": "应用题 (Word Problems)",
                "link": "/docs/academic-math/elementary/word-problems"
              }
            ]
          },
          {
            "text": "初中数学",
            "collapsed": true,
            "link": "/docs/academic-math/junior-high/index",
            "items": [
              {
                "text": "实数 (Real Numbers)",
                "link": "/docs/academic-math/junior-high/real-numbers"
              },
              {
                "text": "整式方程 (Polynomial Equations)",
                "link": "/docs/academic-math/junior-high/linear-equations"
              },
              {
                "text": "整式与因式分解 (Algebraic Expressions & Factorization)",
                "link": "/docs/academic-math/junior-high/algebraic-expressions"
              },
              {
                "text": "平面几何与逻辑证明 (Plane Geometry & Proof)",
                "link": "/docs/academic-math/junior-high/plane-geometry"
              },
              {
                "text": "函数基础 (Functions)",
                "link": "/docs/academic-math/junior-high/functions-basic"
              }
            ]
          },
          {
            "text": "高中数学",
            "collapsed": true,
            "link": "/docs/academic-math/senior-high/index",
            "items": [
              {
                "text": "集合与逻辑 (Sets)",
                "link": "/docs/academic-math/senior-high/sets"
              },
              {
                "text": "基本初等函数 (Functions)",
                "link": "/docs/academic-math/senior-high/elementary-functions"
              },
              {
                "text": "三角函数 (Trigonometry)",
                "link": "/docs/academic-math/senior-high/trigonometry"
              },
              {
                "text": "平面向量 (Planar Vectors)",
                "link": "/docs/academic-math/senior-high/vectors"
              },
              {
                "text": "圆锥曲线 (Conic Sections)",
                "link": "/docs/academic-math/senior-high/conics"
              },
              {
                "text": "概率统计初步 (Stats)",
                "link": "/docs/academic-math/senior-high/stats-basic"
              },
              {
                "text": "函数与导数 (Functions & Derivatives)",
                "link": "/docs/academic-math/senior-high/calculus-intro"
              }
            ]
          }
        ]
      },
      {
        "text": "大学数学 (University Math)",
        "collapsed": true,
        "items": [
          {
            "text": "高等数学与数学分析精要 (Modern Synthesis)",
            "link": "/docs/academic-math/modern-synthesis"
          },
          {
            "text": "数学分析 (Mathematical Analysis)",
            "collapsed": true,
            "link": "/docs/academic-math/analysis/index",
            "items": [
              {
                "text": "上册 (Volume 1)",
                "collapsed": true,
                "items": [
                  {
                    "text": "第一章 实数集与函数",
                    "link": "/docs/academic-math/analysis/real-numbers-and-functions"
                  },
                  {
                    "text": "第二章 数列极限",
                    "link": "/docs/academic-math/analysis/limits"
                  },
                  {
                    "text": "第三章 函数极限",
                    "link": "/docs/academic-math/analysis/function-limits"
                  },
                  {
                    "text": "第四章 函数的连续性",
                    "link": "/docs/academic-math/analysis/continuity"
                  },
                  {
                    "text": "第五章 导数与微分",
                    "link": "/docs/academic-math/analysis/derivatives"
                  },
                  {
                    "text": "第六章 微分中值定理及其应用",
                    "link": "/docs/academic-math/analysis/mean-value-theorems"
                  },
                  {
                    "text": "（补）泰勒展开：局部信息的极限延伸",
                    "link": "/docs/academic-math/analysis/taylor-expansion"
                  },
                  {
                    "text": "（续）凸函数、不等式与极值",
                    "link": "/docs/academic-math/analysis/convexity-and-extremum"
                  },
                  {
                    "text": "第七章 实数的完备性",
                    "link": "/docs/academic-math/analysis/completeness"
                  },
                  {
                    "text": "第八章 不定积分",
                    "link": "/docs/academic-math/analysis/indefinite-integrals"
                  },
                  {
                    "text": "第九章 定积分",
                    "link": "/docs/academic-math/analysis/integrals"
                  },
                  {
                    "text": "第十章 定积分的应用",
                    "link": "/docs/academic-math/analysis/definite-integral-applications"
                  },
                  {
                    "text": "第十一章 反常积分",
                    "link": "/docs/academic-math/analysis/improper-integrals"
                  }
                ]
              },
              {
                "text": "下册 (Volume 2)",
                "collapsed": true,
                "items": [
                  {
                    "text": "第十二章 数项级数",
                    "link": "/docs/academic-math/analysis/series"
                  },
                  {
                    "text": "第十三章 函数列与函数项级数",
                    "link": "/docs/academic-math/analysis/function-sequences"
                  },
                  {
                    "text": "第十四章 幂级数",
                    "link": "/docs/academic-math/analysis/power-series"
                  },
                  {
                    "text": "第十五章 傅里叶级数",
                    "link": "/docs/academic-math/analysis/fourier-series"
                  },
                  {
                    "text": "第十六章 多元函数的极限与连续",
                    "link": "/docs/academic-math/analysis/multivariable-limits"
                  },
                  {
                    "text": "第十七章 多元函数微分学",
                    "link": "/docs/academic-math/analysis/multivariable-differentiation"
                  },
                  {
                    "text": "微分几何：曲线与曲面的局部理论",
                    "link": "/docs/academic-math/analysis/differential-geometry"
                  },
                  {
                    "text": "第十八章 隐函数定理及其应用",
                    "link": "/docs/academic-math/analysis/implicit-function-theorem"
                  },
                  {
                    "text": "第十九章 含参量积分",
                    "link": "/docs/academic-math/analysis/parametric-integrals"
                  },
                  {
                    "text": "第二十章 重积分",
                    "link": "/docs/academic-math/analysis/multiple-integrals"
                  },
                  {
                    "text": "第二十一章 曲线积分",
                    "link": "/docs/academic-math/analysis/line-integrals"
                  },
                  {
                    "text": "第二十二章 曲面积分",
                    "link": "/docs/academic-math/analysis/surface-integrals"
                  },
                  {
                    "text": "第二十三章 矢量分析与场论初步",
                    "link": "/docs/academic-math/analysis/vector-analysis"
                  }
                ]
              },
              {
                "text": "专题补充与进阶 (Supplements)",
                "collapsed": true,
                "items": [
                  {
                    "text": "分析学不等式 (Analytic Inequalities)",
                    "link": "/docs/academic-math/analysis/inequalities"
                  },
                  {
                    "text": "微分方程 (Differential Equations)",
                    "link": "/docs/academic-math/analysis/differential-equations"
                  },
                  {
                    "text": "Riemann-Stieltjes 积分 (The Riemann-Stieltjes Integral)",
                    "link": "/docs/academic-math/analysis/riemann-stieltjes-integral"
                  },
                  {
                    "text": "无穷乘积 (Infinite Products)",
                    "link": "/docs/academic-math/analysis/infinite-products"
                  }
                ]
              }
            ]
          },
          {
            "text": "实变函数（学习路径）",
            "collapsed": false,
            "link": "/docs/academic-math/real-analysis/index",
            "items": [
              {
                "text": "第 1 站：Lebesgue 测度",
                "link": "/docs/academic-math/real-analysis/measure-theory"
              },
              {
                "text": "第 2 站：Lebesgue 积分",
                "link": "/docs/academic-math/real-analysis/lebesgue-integral"
              },
              {
                "text": "第 3 站：L^p 空间",
                "link": "/docs/academic-math/real-analysis/lp-spaces"
              }
            ]
          },
          {
            "text": "复变函数 (Complex Analysis)",
            "collapsed": true,
            "link": "/docs/academic-math/complex-analysis/index",
            "items": [
              {
                "text": "1. 导论与解析性",
                "link": "/docs/academic-math/complex-analysis/index"
              },
              {
                "text": "2. 全纯性质与积分",
                "link": "/docs/academic-math/complex-analysis/holomorphic-functions"
              },
              {
                "text": "3. 级数展开与奇点",
                "link": "/docs/academic-math/complex-analysis/series-expansions"
              },
              {
                "text": "4. 留数理论与应用",
                "link": "/docs/academic-math/complex-analysis/residue-theory"
              },
              {
                "text": "5. 共形映射",
                "link": "/docs/academic-math/complex-analysis/conformal-mapping"
              }
            ]
          },
          {
            "text": "泛函分析 (Functional Analysis)",
            "collapsed": true,
            "link": "/docs/academic-math/functional-analysis/index",
            "items": [
              {
                "text": "Banach 空间：对偶与三大基本定理 (Banach Spaces)",
                "link": "/docs/academic-math/functional-analysis/banach-spaces"
              },
              {
                "text": "Hilbert 空间：内积、正交性与算子基础 (Hilbert Spaces)",
                "link": "/docs/academic-math/functional-analysis/hilbert-spaces"
              },
              {
                "text": "算子谱理论：谱分解与自伴算子 (Spectral Theory)",
                "link": "/docs/academic-math/functional-analysis/spectral-theory"
              }
            ]
          },
          {
            "text": "点集拓扑学 (Topology)",
            "collapsed": true,
            "link": "/docs/academic-math/topology/index",
            "items": [
              {
                "text": "度量空间 (Metric Spaces)",
                "link": "/docs/academic-math/topology/metric-spaces"
              },
              {
                "text": "拓扑空间基础 (Topological Spaces)",
                "link": "/docs/academic-math/topology/topological-spaces"
              },
              {
                "text": "连续映射与同胚 (Continuity & Homeomorphisms)",
                "link": "/docs/academic-math/topology/continuity"
              },
              {
                "text": "分离公理 (Separation Axioms)",
                "link": "/docs/academic-math/topology/separation-axioms"
              },
              {
                "text": "紧致性 (Compactness)",
                "link": "/docs/academic-math/topology/compactness"
              },
              {
                "text": "连通性 (Connectedness)",
                "link": "/docs/academic-math/topology/connectedness"
              },
              {
                "text": "同伦初步 (Basic Homotopy)",
                "link": "/docs/academic-math/topology/homotopy"
              },
              {
                "text": "同调论基础：拓扑不变量的代数化 (Homology Theory)",
                "link": "/docs/academic-math/topology/homology"
              }
            ]
          },
          {
            "text": "高等代数",
            "collapsed": true,
            "link": "/docs/academic-math/algebra/index",
            "items": [
              {
                "text": "多项式 (Polynomial)",
                "link": "/docs/academic-math/algebra/polynomial"
              },
              {
                "text": "行列式 (Determinant)",
                "link": "/docs/academic-math/algebra/determinant"
              },
              {
                "text": "线性方程组 (Linear Equations)",
                "link": "/docs/academic-math/algebra/linear-equations"
              },
              {
                "text": "向量空间与线性变换 (Vector Spaces and Linear Transformations)",
                "link": "/docs/academic-math/algebra/vector-spaces-and-linear-transformations"
              },
              {
                "text": "特征值、特征向量与 Jordan 标准形",
                "link": "/docs/academic-math/algebra/eigenvalues-and-jordan-form"
              },
              {
                "text": "奇异值分解 (Singular Value Decomposition, SVD)",
                "link": "/docs/academic-math/algebra/singular-value-decomposition"
              },
              {
                "text": "内积空间 (Inner Product Spaces)",
                "link": "/docs/academic-math/algebra/inner-product-spaces"
              },
              {
                "text": "Cayley-Hamilton 定理与有理标准形",
                "link": "/docs/academic-math/algebra/cayley-hamilton-and-rational-canonical-form"
              },
              {
                "text": "双线性型 (Bilinear Forms)",
                "link": "/docs/academic-math/algebra/bilinear-forms"
              },
              {
                "text": "矩阵与线性变换 (Matrix and Linear Transformations)",
                "link": "/docs/academic-math/algebra/matrix"
              },
              {
                "text": "二次型 (Quadratic Forms)",
                "link": "/docs/academic-math/algebra/quadratic-forms"
              },
              {
                "text": "张量积 (Tensor Product)",
                "link": "/docs/academic-math/algebra/tensor-product"
              }
            ]
          },
          {
            "text": "数学与算法竞赛专题 (Mathematics & CP)",
            "link": "/docs/math/index"
          },
          {
            "text": "数论基础与进阶",
            "link": "/docs/math/number-theory"
          },
          {
            "text": "组合计数与博弈论",
            "link": "/docs/math/combinatorics-and-game-theory"
          },
          {
            "text": "概率期望与随机化算法",
            "link": "/docs/math/probability-and-randomized-algorithms"
          },
          {
            "text": "模运算与同余系统 (Modular Arithmetic)",
            "link": "/docs/math/modint"
          },
          {
            "text": "矩阵加速：从线性递推到图论优化",
            "link": "/docs/math/matrix-fast-pow"
          },
          {
            "text": "抽象代数",
            "collapsed": true,
            "link": "/docs/academic-math/abstract-algebra/index",
            "items": [
              {
                "text": "群论 (Groups)",
                "link": "/docs/academic-math/abstract-algebra/groups"
              },
              {
                "text": "群作用与 Sylow 定理 (Group Actions and Sylow Theorems)",
                "link": "/docs/academic-math/abstract-algebra/group-actions-and-sylow"
              },
              {
                "text": "环论 (Rings)",
                "link": "/docs/academic-math/abstract-algebra/rings"
              },
              {
                "text": "模与域扩张 (Modules and Field Extensions)",
                "link": "/docs/academic-math/abstract-algebra/modules-and-field-extensions"
              },
              {
                "text": "格 (Lattices)",
                "link": "/docs/academic-math/abstract-algebra/lattices"
              }
            ]
          },
          {
            "text": "离散数学",
            "collapsed": true,
            "link": "/docs/academic-math/discrete-math/index",
            "items": [
              {
                "text": "命题演算与形式系统 (Propositional Calculus)",
                "link": "/docs/academic-math/discrete-math/logic"
              },
              {
                "text": "集合论：集合代数与基数 (Set Theory)",
                "link": "/docs/academic-math/discrete-math/set-theory"
              },
              {
                "text": "关系与函数 (Relations and Functions)",
                "link": "/docs/academic-math/discrete-math/relations-and-functions"
              },
              {
                "text": "关系闭包与 Warshall 算法",
                "link": "/docs/academic-math/discrete-math/relation-closures-and-warshall"
              },
              {
                "text": "代数系统基础 (Algebraic Systems)",
                "link": "/docs/academic-math/discrete-math/algebraic-systems"
              },
              {
                "text": "格论 (Lattice Theory)",
                "link": "/docs/academic-math/discrete-math/lattice-theory"
              },
              {
                "text": "布尔代数与代数化表示 (Boolean Algebra)",
                "link": "/docs/academic-math/discrete-math/boolean-algebra-and-logic-circuits"
              },
              {
                "text": "图论基础 (Graph Theory)",
                "link": "/docs/academic-math/discrete-math/graph-theory"
              },
              {
                "text": "组合数学 (Combinatorics)",
                "link": "/docs/academic-math/discrete-math/combinatorics"
              },
              {
                "text": "递推关系与生成函数 (Recurrence and Generating Functions)",
                "link": "/docs/academic-math/discrete-math/recurrence-and-generating-functions"
              }
            ]
          },
          {
            "text": "数值分析 (Numerical Analysis)",
            "collapsed": true,
            "link": "/docs/academic-math/numerical-analysis/index",
            "items": [
              {
                "text": "多项式插值：Lagrange 与 Newton 公式",
                "link": "/docs/academic-math/numerical-analysis/interpolation"
              },
              {
                "text": "线性方程组数值解法 (Linear Systems)",
                "link": "/docs/academic-math/numerical-analysis/linear-systems"
              },
              {
                "text": "函数拟合：最小二乘法 (Least Squares)",
                "link": "/docs/academic-math/numerical-analysis/fitting"
              },
              {
                "text": "数值积分：Newton-Cotes 公式与复化求积",
                "link": "/docs/academic-math/numerical-analysis/integration"
              },
              {
                "text": "非线性方程数值解：迭代与收敛",
                "link": "/docs/academic-math/numerical-analysis/nonlinear-equations"
              },
              {
                "text": "常微分方程数值解法 (ODE Numerical Methods)",
                "link": "/docs/academic-math/numerical-analysis/ode"
              }
            ]
          },
          {
            "text": "概率论与数理统计 (Probability & Statistics)",
            "collapsed": true,
            "link": "/docs/academic-math/probability/index",
            "items": [
              {
                "text": "事件与概率公理化体系 (Events & Axiomatic Probability)",
                "link": "/docs/academic-math/probability/events"
              },
              {
                "text": "离散型随机变量 (Discrete Random Variables)",
                "link": "/docs/academic-math/probability/discrete-rv"
              },
              {
                "text": "连续型随机变量 (Continuous Random Variables)",
                "link": "/docs/academic-math/probability/continuous-rv"
              },
              {
                "text": "抽样分布 (Sampling Distributions)",
                "link": "/docs/academic-math/probability/sampling-distributions"
              },
              {
                "text": "极限定理 (Limit Theorems)",
                "link": "/docs/academic-math/probability/limit-theorems"
              },
              {
                "text": "参数估计 (Parameter Estimation)",
                "link": "/docs/academic-math/probability/parameter-estimation"
              },
              {
                "text": "假设检验 (Hypothesis Testing)",
                "link": "/docs/academic-math/probability/hypothesis-testing"
              },
              {
                "text": "特征函数 (Characteristic Functions)",
                "link": "/docs/academic-math/probability/characteristic-functions"
              }
            ]
          },
          {
            "text": "数理统计 (Mathematical Statistics)",
            "collapsed": true,
            "link": "/docs/academic-math/statistics/index",
            "items": [
              {
                "text": "抽样分布 (Sampling Distributions)",
                "link": "/docs/academic-math/statistics/sampling"
              },
              {
                "text": "参数估计 (Estimation)",
                "link": "/docs/academic-math/statistics/estimation"
              },
              {
                "text": "假设检验 (Hypothesis Testing)",
                "link": "/docs/academic-math/statistics/hypothesis-testing"
              },
              {
                "text": "回归分析与方差分析 (Regression & ANOVA)",
                "link": "/docs/academic-math/statistics/regression"
              }
            ]
          }
        ]
      }
    ]
  }
];

const ai: SidebarItem[] = [
  {
    "text": "人工智能",
    "collapsed": true,
    "link": "/docs/ai/index",
    "items": [
      {
        "text": "人工智能精要：从机器学习、深度学习到大模型架构与自然语言处理",
        "link": "/docs/ai/ai-essentials"
      },
      {
        "text": "高等数学与 AI 原语",
        "link": "/docs/ai/higher-math-and-ai"
      },
      {
        "text": "AI/LLM 架构专题 (Deep Dive)",
        "link": "/docs/ai/llm-architecture-deep-dive"
      },
      {
        "text": "机器学习",
        "link": "/docs/ai/machine-learning"
      },
      {
        "text": "深度学习",
        "link": "/docs/ai/deep-learning"
      },
      {
        "text": "自然语言处理",
        "link": "/docs/ai/nlp"
      }
    ]
  }
];

const infosec: SidebarItem[] = [
  {
    "text": "信息安全",
    "collapsed": true,
    "link": "/docs/infosec/index",
    "items": [
      {
        "text": "Web 安全",
        "link": "/docs/infosec/web-security"
      },
      {
        "text": "密码学",
        "link": "/docs/infosec/cryptography"
      },
      {
        "text": "二进制安全 (PWN)",
        "link": "/docs/infosec/pwn"
      }
    ]
  }
];

const cs: SidebarItem[] = [
  {
    "text": "计算机科学",
    "collapsed": true,
    "link": "/docs/cs/index",
    "items": [
      {
        "text": "Linux",
        "collapsed": true,
        "link": "/docs/cs/linux/index",
        "items": [
          {
            "text": "Linux 基础命令",
            "link": "/docs/cs/linux/basic-commands"
          },
          {
            "text": "Linux 权限管理",
            "link": "/docs/cs/linux/permissions"
          },
          {
            "text": "Linux 文件系统 (FHS)",
            "link": "/docs/cs/linux/file-system"
          },
          {
            "text": "进程与作业控制 (Process & Job Control)",
            "link": "/docs/cs/linux/process-management"
          },
          {
            "text": "网络工具与远程登录 (Network Tools & SSH)",
            "link": "/docs/cs/linux/network-tools"
          },
          {
            "text": "Shell 脚本编程 (Shell Scripting)",
            "link": "/docs/cs/linux/shell-scripting"
          }
        ]
      },
      {
        "text": "C 语言",
        "collapsed": true,
        "link": "/docs/cs/c/index",
        "items": [
          {
            "text": "C 语言基础语法",
            "link": "/docs/cs/c/basic-syntax"
          },
          {
            "text": "内存模型与指针深度剖析 (Memory Model & Pointers)",
            "link": "/docs/cs/c/pointers"
          },
          {
            "text": "内存管理 (Memory Management)",
            "link": "/docs/cs/c/memory-management"
          },
          {
            "text": "结构体与联合体 (Structures & Unions)",
            "link": "/docs/cs/c/structures-unions"
          },
          {
            "text": "预处理器与宏 (Preprocessor & Macros)",
            "link": "/docs/cs/c/preprocessor"
          },
          {
            "text": "文件I/O操作 (File I/O)",
            "link": "/docs/cs/c/file-io"
          },
          {
            "text": "C标准库详解 (Standard Library)",
            "link": "/docs/cs/c/stdlib"
          }
        ]
      },
      {
        "text": "C++",
        "collapsed": true,
        "link": "/docs/cs/cpp/index",
        "items": [
          {
            "text": "面向对象基础 (OOP Basics)",
            "link": "/docs/cs/cpp/oop-basics"
          },
          {
            "text": "继承与多态 (Inheritance & Polymorphism)",
            "link": "/docs/cs/cpp/inheritance-polymorphism"
          },
          {
            "text": "模板与泛型编程 (Templates)",
            "link": "/docs/cs/cpp/templates"
          },
          {
            "text": "STL容器与算法详解 (STL Containers & Algorithms)",
            "link": "/docs/cs/cpp/stl-basics"
          },
          {
            "text": "现代 C++ 特性 (Modern C++)",
            "link": "/docs/cs/cpp/modern-cpp"
          },
          {
            "text": "异常处理 (Exception Handling)",
            "link": "/docs/cs/cpp/exceptions"
          },
          {
            "text": "C++内存模型与并发 (Memory Model & Concurrency)",
            "link": "/docs/cs/cpp/memory-model"
          },
          {
            "text": "编译、链接与工具链 (Build & Toolchain)",
            "link": "/docs/cs/cpp/build-and-toolchain"
          }
        ]
      },
      {
        "text": "Python",
        "collapsed": true,
        "link": "/docs/cs/python/index",
        "items": [
          {
            "text": "Python 基础与容器 (Basics)",
            "link": "/docs/cs/python/basics"
          },
          {
            "text": "函数与模块化 (Functions & Modules)",
            "link": "/docs/cs/python/functions-modules"
          },
          {
            "text": "Python 进阶特性 (Advanced Features)",
            "link": "/docs/cs/python/advanced"
          },
          {
            "text": "标准库与工程化 (Stdlib & Engineering)",
            "link": "/docs/cs/python/stdlib-and-engineering"
          },
          {
            "text": "并发与性能工程 (Concurrency & Performance)",
            "link": "/docs/cs/python/concurrency-and-performance"
          }
        ]
      },
      {
        "text": "数据结构与算法(理论)",
        "collapsed": true,
        "link": "/docs/cs/ds/index",
        "items": [
          {
            "text": "线性结构 (Linear Structures)",
            "link": "/docs/cs/ds/linear-structures"
          },
          {
            "text": "树与平衡树 (Trees & Balanced Trees)",
            "link": "/docs/cs/ds/trees"
          },
          {
            "text": "哈希表 (Hash Tables)",
            "link": "/docs/cs/ds/hash-tables"
          }
        ]
      },
      {
        "text": "计算机组成原理",
        "collapsed": true,
        "link": "/docs/cs/organization/index",
        "items": [
          {
            "text": "数据表示与运算 (Data Representation)",
            "link": "/docs/cs/organization/data-representation"
          },
          {
            "text": "指令集与流水线 (ISA & Pipeline)",
            "link": "/docs/cs/organization/isa-and-pipeline"
          },
          {
            "text": "存储层次与 Cache (Memory Hierarchy)",
            "link": "/docs/cs/organization/memory-hierarchy"
          },
          {
            "text": "性能量化与基准测评 (Performance Quantification)",
            "link": "/docs/cs/organization/performance-quantification"
          }
        ]
      },
      {
        "text": "操作系统",
        "collapsed": true,
        "link": "/docs/cs/os/index",
        "items": [
          {
            "text": "进程与线程 (Processes & Threads)",
            "link": "/docs/cs/os/processes-threads"
          },
          {
            "text": "处理器调度 (CPU Scheduling)",
            "link": "/docs/cs/os/cpu-scheduling"
          },
          {
            "text": "同步与死锁 (Synchronization & Deadlock)",
            "link": "/docs/cs/os/synchronization"
          },
          {
            "text": "内存管理 (Memory Management)",
            "link": "/docs/cs/os/memory-management"
          },
          {
            "text": "文件系统原理 (File Systems)",
            "link": "/docs/cs/os/file-systems"
          },
          {
            "text": "I/O 管理与设备驱动 (I/O Subsystem)",
            "link": "/docs/cs/os/io-subsystem"
          },
          {
            "text": "进程间通信 (Inter-Process Communication)",
            "link": "/docs/cs/os/inter-process-communication"
          }
        ]
      },
      {
        "text": "计算机网络",
        "collapsed": true,
        "link": "/docs/cs/network/index",
        "items": [
          {
            "text": "物理层 (Physical Layer)",
            "link": "/docs/cs/network/physical-layer"
          },
          {
            "text": "数据链路层 (Data Link Layer)",
            "link": "/docs/cs/network/data-link-layer"
          },
          {
            "text": "网络层 (Network Layer)",
            "link": "/docs/cs/network/network-layer"
          },
          {
            "text": "传输层 (Transport Layer)",
            "link": "/docs/cs/network/transport-layer"
          },
          {
            "text": "应用层与 Socket 编程 (Application Layer & Socket)",
            "link": "/docs/cs/network/application-layer"
          }
        ]
      },
      {
        "text": "数据库系统",
        "collapsed": true,
        "link": "/docs/cs/database/index",
        "items": [
          {
            "text": "关系型数据库理论 (Relational Database Theory)",
            "link": "/docs/cs/database/relational-theory"
          },
          {
            "text": "SQL语言详解 (SQL Fundamentals)",
            "link": "/docs/cs/database/sql-basics"
          },
          {
            "text": "数据库设计与范式 (Design & Normalization)",
            "link": "/docs/cs/database/design-normalization"
          },
          {
            "text": "事务与并发控制 (Transactions & Concurrency)",
            "link": "/docs/cs/database/transactions"
          },
          {
            "text": "索引与查询优化 (Indexing & Query Optimization)",
            "link": "/docs/cs/database/indexing-optimization"
          },
          {
            "text": "存储引擎原理 (Storage Engine Internals)",
            "link": "/docs/cs/database/storage-engines"
          },
          {
            "text": "NoSQL数据库 (NoSQL Databases)",
            "link": "/docs/cs/database/nosql"
          },
          {
            "text": "数据仓库与大数据 (Data Warehousing & Big Data)",
            "link": "/docs/cs/database/data-warehousing"
          }
        ]
      },
      {
        "text": "编译原理",
        "collapsed": true,
        "link": "/docs/cs/compilers/index",
        "items": [
          {
            "text": "词法分析 (Lexical Analysis)",
            "link": "/docs/cs/compilers/lexical-analysis"
          },
          {
            "text": "语法分析 (Syntax Analysis)",
            "link": "/docs/cs/compilers/syntax-analysis"
          },
          {
            "text": "语义分析与中间代码 (Semantic Analysis & IR)",
            "link": "/docs/cs/compilers/semantic-analysis"
          },
          {
            "text": "代码优化 (Code Optimization)",
            "link": "/docs/cs/compilers/code-optimization"
          },
          {
            "text": "代码生成 (Code Generation)",
            "link": "/docs/cs/compilers/code-generation"
          }
        ]
      },
      {
        "text": "软件工程",
        "collapsed": true,
        "link": "/docs/cs/software-engineering/index",
        "items": [
          {
            "text": "Git 基础 (Git Basics)",
            "link": "/docs/cs/software-engineering/git-basics"
          },
          {
            "text": "Git 协作流 (Git Workflow)",
            "link": "/docs/cs/software-engineering/git-workflow"
          },
          {
            "text": "设计原则与SOLID (Design Principles)",
            "link": "/docs/cs/software-engineering/design-principles"
          },
          {
            "text": "创建型模式 (Creational Patterns)",
            "link": "/docs/cs/software-engineering/creational-patterns"
          },
          {
            "text": "结构型模式 (Structural Patterns)",
            "link": "/docs/cs/software-engineering/structural-patterns"
          },
          {
            "text": "行为型模式 (Behavioral Patterns)",
            "link": "/docs/cs/software-engineering/behavioral-patterns"
          },
          {
            "text": "测试与质量保证 (Testing & Quality)",
            "link": "/docs/cs/software-engineering/testing-and-quality"
          },
          {
            "text": "软件架构模式 (Architecture Patterns)",
            "link": "/docs/cs/software-engineering/architecture-patterns"
          },
          {
            "text": "DevOps 与持续交付 (DevOps & CI/CD)",
            "link": "/docs/cs/software-engineering/devops-and-cicd"
          }
        ]
      },
      {
        "text": "计算理论基础",
        "collapsed": true,
        "link": "/docs/cs/theory/index",
        "items": [
          {
            "text": "自动机与形式语言 (Automata & Formal Languages)",
            "link": "/docs/cs/theory/automata-and-formal-languages"
          },
          {
            "text": "图灵机与可计算性 (Turing Machines & Computability)",
            "link": "/docs/cs/theory/turing-machines-and-computability"
          },
          {
            "text": "计算复杂度理论 (Complexity Theory)",
            "link": "/docs/cs/theory/complexity-theory"
          }
        ]
      },
      {
        "text": "编程语言理论",
        "collapsed": true,
        "link": "/docs/cs/pl/index",
        "items": [
          {
            "text": "类型系统 (Type Systems)",
            "link": "/docs/cs/pl/type-systems"
          },
          {
            "text": "解释器与虚拟机 (Interpreters & VMs)",
            "link": "/docs/cs/pl/interpreter-and-vm"
          }
        ]
      },
      {
        "text": "分布式系统",
        "collapsed": true,
        "link": "/docs/cs/distributed/index",
        "items": [
          {
            "text": "一致性与共识 (Consistency & Consensus)",
            "link": "/docs/cs/distributed/consistency-and-consensus"
          },
          {
            "text": "分布式通信与 RPC (RPC & Messaging)",
            "link": "/docs/cs/distributed/rpc-and-communication"
          },
          {
            "text": "分布式存储与扩展 (Distributed Storage & Scaling)",
            "link": "/docs/cs/distributed/distributed-storage"
          }
        ]
      },
      {
        "text": "云计算与虚拟化",
        "collapsed": true,
        "link": "/docs/cs/cloud/index",
        "items": [
          {
            "text": "虚拟化原理 (Virtualization)",
            "link": "/docs/cs/cloud/virtualization"
          },
          {
            "text": "容器与编排 (Containers & Orchestration)",
            "link": "/docs/cs/cloud/containers-and-orchestration"
          },
          {
            "text": "云服务模型与部署实践 (Service Models & Deployment)",
            "link": "/docs/cs/cloud/service-models-and-deployment"
          }
        ]
      },
      {
        "text": "计算机系统安全",
        "link": "/docs/cs/system-security"
      },
      {
        "text": "形式化方法与程序验证",
        "link": "/docs/cs/formal-verification"
      },
      {
        "text": "并行与高性能计算",
        "link": "/docs/cs/parallel-computing"
      },
      {
        "text": "计算机系统与 C++ 深度精要",
        "link": "/docs/cs/computer-system-essentials"
      }
    ]
  }
];

const resources: SidebarItem[] = [
  {
    "text": "资源导航",
    "link": "/docs/resources/index"
  }
];

const quant: SidebarItem[] = [
  {
    "text": "量化交易",
    "collapsed": false,
    "link": "/docs/quant/index",
    "items": [
      {
        "text": "基础入门",
        "collapsed": true,
        "link": "/docs/quant/basics/index",
        "items": [
          {
            "text": "金融市场基础",
            "link": "/docs/quant/basics/market-fundamentals"
          },
          {
            "text": "交易机制与订单类型",
            "link": "/docs/quant/basics/trading-mechanism"
          }
        ]
      },
      {
        "text": "量化数学",
        "collapsed": true,
        "link": "/docs/quant/math/index",
        "items": [
          {
            "text": "时间序列分析",
            "link": "/docs/quant/math/time-series"
          }
        ]
      },
      {
        "text": "策略开发",
        "collapsed": true,
        "link": "/docs/quant/strategy/index",
        "items": [
          {
            "text": "动量策略",
            "link": "/docs/quant/strategy/momentum"
          },
          {
            "text": "均值回归策略",
            "link": "/docs/quant/strategy/mean-reversion"
          },
          {
            "text": "趋势跟踪策略",
            "link": "/docs/quant/strategy/trend-following"
          }
        ]
      },
      {
        "text": "编程与工具",
        "link": "/docs/quant/programming/index"
      },
      {
        "text": "机器学习",
        "link": "/docs/quant/ml/index"
      },
      {
        "text": "回测系统",
        "collapsed": true,
        "link": "/docs/quant/backtest/index",
        "items": [
          {
            "text": "向量化回测",
            "link": "/docs/quant/backtest/vectorized"
          },
          {
            "text": "事件驱动回测",
            "link": "/docs/quant/backtest/event-driven"
          }
        ]
      },
      {
        "text": "风险管理",
        "collapsed": true,
        "link": "/docs/quant/risk/index",
        "items": [
          {
            "text": "仓位管理",
            "link": "/docs/quant/risk/position-sizing"
          }
        ]
      },
      {
        "text": "实用工具",
        "link": "/docs/quant/tools/index"
      },
      {
        "text": "区块链与加密货币",
        "collapsed": true,
        "link": "/docs/quant/blockchain/index",
        "items": [
          {
            "text": "区块链基础",
            "link": "/docs/quant/blockchain/fundamentals"
          },
          {
            "text": "加密市场微观结构",
            "link": "/docs/quant/blockchain/market-structure"
          },
          {
            "text": "加密货币量化策略",
            "link": "/docs/quant/blockchain/trading-strategies"
          },
          {
            "text": "DeFi 量化策略",
            "link": "/docs/quant/blockchain/defi-strategies"
          },
          {
            "text": "加密货币高频交易",
            "link": "/docs/quant/blockchain/high-frequency"
          },
          {
            "text": "数据获取与基础设施",
            "link": "/docs/quant/blockchain/data-and-infrastructure"
          },
          {
            "text": "实盘部署与运维",
            "link": "/docs/quant/blockchain/deployment"
          }
        ]
      },
      {
        "text": "实战案例",
        "link": "/docs/quant/practice/index"
      }
    ]
  }
];

const finance: SidebarItem[] = [
  {
    "text": "金融知识库",
    "collapsed": false,
    "link": "/docs/finance/index",
    "items": [
      {
        "text": "金融基础理论",
        "collapsed": true,
        "link": "/docs/finance/basics/index"
      },
      {
        "text": "投资学",
        "collapsed": true,
        "link": "/docs/finance/investment/index"
      },
      {
        "text": "公司金融",
        "collapsed": true,
        "link": "/docs/finance/corporate/index"
      },
      {
        "text": "金融市场与机构",
        "collapsed": true,
        "link": "/docs/finance/markets/index"
      },
      {
        "text": "金融数学",
        "collapsed": true,
        "link": "/docs/finance/math/index"
      },
      {
        "text": "行为金融学",
        "collapsed": true,
        "link": "/docs/finance/behavioral/index"
      },
      {
        "text": "固定收益",
        "collapsed": true,
        "link": "/docs/finance/fixed-income/index"
      },
      {
        "text": "权益投资",
        "collapsed": true,
        "link": "/docs/finance/equity/index"
      },
      {
        "text": "金融衍生品",
        "collapsed": true,
        "link": "/docs/finance/derivatives/index"
      }
    ]
  }
];

export const sidebar: DefaultTheme.Sidebar = {
  '/docs/academic-math/': math,
  '/docs/math/': math,
  '/docs/ai/': ai,
  '/docs/infosec/': infosec,
  '/docs/cs/': cs,
  '/docs/quant/': quant,
  '/docs/finance/': finance,
  '/docs/resources/': resources,
  '/docs/cp/': algo,
  '/docs/basic/': algo,
  '/docs/search/': algo,
  '/docs/ds/': algo,
  '/docs/graph/': algo,
  '/docs/dp/': algo,
  '/docs/string/': algo,
  '/docs/geometry/': algo,
  '/docs/': algo,
};
